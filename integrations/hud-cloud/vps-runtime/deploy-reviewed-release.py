#!/usr/bin/python3
"""Single-authority VPS deployment. A verified protected main run may request
one exact reviewed release; no remote shell or database state is accepted."""
import grp, hashlib, json, os, re, shutil, stat, subprocess, tempfile, time, urllib.request
from pathlib import Path

ROOT=Path('/opt/rovor/runtime')
SPOOL=Path('/var/lib/rovor-hud-release')
PRIVATE=ROOT/'hud-authority-stage-415f6da8/private'
DB=PRIVATE/'staging.sqlite'
CONFIG=PRIVATE/'runtime-config.json'
NODE=str(ROOT/'node24-hud')
IMAGE='node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202'
GITHUB='https://api.github.com/repos/TeamRovor/rovor-video-engine'
REPO='https://github.com/TeamRovor/rovor-video-engine.git'
SHA=re.compile(r'[a-f0-9]{40}\Z')
WORKER='rovor-worker-worker-1'
HUD='rovor-hud-runtime'
OWNER='rovor-owner-owner-console-1'
KEEP_RELEASES=4
KEEP_BACKUPS=3
KEEP_ROLLBACKS=3
MIN_DEPLOY_INTERVAL=900
# Briefly prefer a newer main while its independent checks finish instead
# of restarting twice and making employee releases wait another interval.
COALESCE_GRACE=120
LAST_ACTIVATION='last-hud-activation'
RESTORED_MOUNT='.vps-restored-mount'
class Wait(Exception): pass
class Fail(Exception): pass
def command(args,timeout=90,check=True):
    try: r=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=timeout)
    except (OSError,subprocess.TimeoutExpired): raise Fail('command_unavailable')
    if check and r.returncode: raise Fail('command_failed')
    return r.stdout.decode('utf8',errors='replace').strip() if check else r.returncode==0
# Reuse the already-installed repository-scoped GitHub App's read-only
# token. Anonymous VPS quota is shared across releases and can exhaust while
# exact protected checks are green. No privileged write token or API bypass.
_READ_TOKEN=None
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None

def read_token():
    global _READ_TOKEN
    if _READ_TOKEN is not None:return _READ_TOKEN
    # Preserve the existing public verification on an initial bootstrap only.
    if not (ROOT/'current-hud-release').is_file():return None
    try:
        live=(ROOT/'current-hud-release').read_text().strip()
        if not SHA.fullmatch(live):raise ValueError()
        module=ROOT/'hud-releases'/live/'integrations/hud-cloud/github-app.mjs'
        code='''import {readFileSync} from "node:fs";import {pathToFileURL} from "node:url";const m=await import(pathToFileURL(process.argv[1]).href);const env=JSON.parse(readFileSync(process.argv[2],"utf8"));env.ROVOR_VPS_PACKET_CAPACITY=true;process.stdout.write(await m.mintGithubReadToken(env));'''
        value=command([NODE,'--input-type=module','-e',code,str(module),str(CONFIG)],timeout=35)
        if not re.fullmatch(r'[!-~]{20,1024}',value):raise ValueError()
        _READ_TOKEN=value
        return value
    except Exception:raise Wait('github_read_authorization_unavailable')

def api(path):
    if not re.fullmatch(r'/compare/[a-f0-9]{40}\.\.\.[a-f0-9]{40}\?per_page=1|/actions/runs/[1-9][0-9]*(?:/jobs\?per_page=100)?',path):
        raise Fail('github_verification_path_invalid')
    try:
        headers={'Accept':'application/vnd.github+json','User-Agent':'ROVOR-VPS-protected-release','X-GitHub-Api-Version':'2022-11-28'}
        token=read_token()
        if token:headers['Authorization']='Bearer '+token
        req=urllib.request.Request(GITHUB+path,headers=headers)
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=15) as response:return json.load(response)
    except Wait:raise
    except Exception:raise Wait('github_verification_unavailable')
def head():
    parts=command(['git','ls-remote',REPO,'refs/heads/main'],timeout=20).split()
    if len(parts)!=2 or not SHA.fullmatch(parts[0]): raise Fail('main_unverified')
    return parts[0]
def status(sha,run_id,state,reason=None):
    value={'sha':sha,'run_id':run_id,'state':state}
    if reason: value['reason']=reason
    directory=SPOOL/'status'
    with tempfile.NamedTemporaryFile(dir=directory,prefix='.status-',delete=False) as f:
        f.write(json.dumps(value).encode());f.flush();os.fsync(f.fileno());tmp=f.name
    os.chmod(tmp,0o640);os.chown(tmp,0,grp.getgrnam('rovor-hud-release').gr_gid);os.replace(tmp,directory/(sha+'.json'))
def request(path):
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW)
    try:
        st=os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_size>2048: raise Fail('invalid_request')
        value=json.loads(os.read(fd,2048))
    finally: os.close(fd)
    if not isinstance(value,dict) or set(value)!={'sha','run_id'} or value['sha']+'.json'!=path.name or not SHA.fullmatch(value['sha']) or type(value['run_id']) is not int or value['run_id']<=0: raise Fail('invalid_request')
    return value['sha'],value['run_id']
def ancestor(older,newer):
    if older==newer:return True
    if not SHA.fullmatch(older) or not SHA.fullmatch(newer):return False
    proof=api('/compare/'+older+'...'+newer+'?per_page=1')
    return proof.get('status')=='ahead' and proof.get('base_commit',{}).get('sha')==older and proof.get('merge_base_commit',{}).get('sha')==older

def eligible_release(sha):
    # A tested main ancestor can advance the live revision while newer main
    # changes wait for their own checks; no branch or untested head is deployed.
    # The release lock serializes activation, and both ancestry checks run
    # again at the point of activation to forbid a downgrade or divergence.
    tip=head()
    if not ancestor(sha,tip):raise Fail('superseded_by_main')
    marker=ROOT/'current-hud-release'
    if marker.is_file():
        live=marker.read_text().strip()
        if not SHA.fullmatch(live) or not ancestor(live,sha):raise Fail('superseded_by_main')
    elif sha!=tip:raise Fail('superseded_by_main')

def verify_protected_run(sha,rid):
    run=api(f'/actions/runs/{rid}')
    if run.get('id')!=rid or run.get('workflow_id')!=398705089 or run.get('head_sha')!=sha or run.get('head_branch')!='main' or run.get('event') not in ('push','workflow_dispatch') or run.get('path','').split('@')[0]!='.github/workflows/deploy-private-hud-cloudflare.yml': raise Fail('unapproved_workflow')
    jobs=api(f'/actions/runs/{rid}/jobs?per_page=100').get('jobs',[])
    if not any(j.get('name')=='safety-tests' and j.get('conclusion')=='success' for j in jobs): raise Wait('safety_checks_pending')
    if not any(j.get('name')=='deploy-vps' and j.get('status')=='in_progress' for j in jobs): raise Fail('protected_deploy_not_active')
def verify(sha,rid):
    eligible_release(sha)
    verify_protected_run(sha,rid)
def tool(release,*args,timeout=120):
    return command([NODE,str(release/'integrations/hud-cloud/vps-runtime/release-tools.mjs'),*map(str,args)],timeout=timeout)
def prepare(sha,rid):
    release=ROOT/'hud-releases'/sha
    marker=release/'.vps-prepared'
    if marker.is_file() and marker.read_text()==sha: return release
    if release.exists():
        # Preserve the incomplete candidate and retry from a new verified
        # checkout. This is never a live directory or a prepared release.
        if release.is_symlink() or not release.is_dir() or marker.exists() or (ROOT/'current-hud-release').is_file() and (ROOT/'current-hud-release').read_text().strip()==sha:
            raise Fail('incomplete_candidate_requires_review')
        failed=release.with_name(sha+'.incomplete-'+str(time.time_ns()))
        release.rename(failed)
    release.parent.mkdir(mode=0o700,exist_ok=True)
    command(['git','clone','--quiet','--depth','1','--filter=blob:none','--sparse',REPO,str(release)],timeout=150)
    if command(['git','-C',str(release),'rev-parse','HEAD'])!=sha:
        command(['git','-C',str(release),'fetch','--quiet','--depth','1','origin',sha],timeout=150)
        command(['git','-C',str(release),'checkout','--quiet','--detach',sha],timeout=60)
    if command(['git','-C',str(release),'rev-parse','HEAD'])!=sha: raise Fail('candidate_head_mismatch')
    command(['git','-C',str(release),'sparse-checkout','set','integrations','dashboard','business','architecture','coordination','tools','tests'],timeout=150)
    command([NODE,str(release/'integrations/hud-cloud/build-repo-snapshot.mjs')],timeout=60)
    for name in ('test_vps_hud_sqlite.mjs','test_vps_hud_edge.mjs','test_vps_hud_import.mjs','test_vps_hud_runtime.mjs'):
        command([NODE,'--test',str(release/'tests'/name)],timeout=30)
    with tempfile.TemporaryDirectory(prefix='hud-release-preflight-',dir=ROOT/'hud-releases') as tmp:
        snapshot=Path(tmp)/'candidate.sqlite'
        tool(release,'clone',DB,snapshot)
        tool(release,'schema',snapshot,release/'integrations/hud-cloud/schema.sql')
        tool(release,'preflight',release,snapshot,CONFIG,sha)
    # systemd's UMask protects the stage and the private database. Only
    # the reviewed mount must be readable by the image's non-root bun user.
    command(['chmod','-R','a+rX',str(release/'integrations/hud-cloud')])
    command(['docker','run','--rm','--network','none','--user','bun','--memory','128m','--cpus','0.4','-v',str(release/'integrations/hud-cloud')+':/app:ro','-w','/app','oven/bun@sha256:1846adf22496bd711036aae8be147e57bdebbaea2e5264e3e0b5af1db187d9a4','bun','build','--target=bun','--outdir','/tmp/rovor-smoke','/app/railway-worker.mjs','/app/omniroute-door.mjs'],timeout=45)
    marker.write_text(sha)
    return release
def health(sha):
    if not SHA.fullmatch(sha): return False
    # Verify the requested revision rather than accepting whichever revision
    # the running container claims. The actual employee domain must serve
    # that same exact revision, not just a successful JSON status.
    code="const expected="+json.dumps(sha)+";"+"""import {readFileSync} from 'node:fs';const c=JSON.parse(readFileSync('/private/runtime-config.json','utf8'));const h={Cookie:'rovor_hud_reader='+c.HUD_READER_TOKEN,Accept:'text/html'};const marker='data-rovor-release="'+expected+'"';if(process.env.ROVOR_HUD_RELEASE_SHA!==expected)process.exit(1);const opts={headers:h,redirect:'manual',cache:'no-store'};const a=await fetch('http://127.0.0.1:18331/',opts);if(a.status!==200||!(await a.text()).includes(marker))process.exit(1);const live=await fetch('https://employees.rovordigital.com/',opts);if(live.status!==200||!(await live.text()).includes(marker))process.exit(2);const b=await fetch('https://employees.rovordigital.com/api/hud/workforce/status',{...opts,headers:{Cookie:h.Cookie,Accept:'application/json'}});if(b.status!==200)process.exit(3);await b.body?.cancel();"""
    for _ in range(8):
        try:
            if command(['docker','exec',HUD,'node','--input-type=module','-e',code],timeout=15,check=False): return True
        except Fail as e:
            # A timed-out external readback during startup is not a passed
            # check, but it must not discard the remaining bounded attempts.
            if str(e)!='command_unavailable':raise
        time.sleep(2)
    return False
def graph_digest(root,entry):
    root=Path(root).resolve();seen=set();stack=[root/entry];result=hashlib.sha256()
    while stack:
        p=stack.pop().resolve()
        if p in seen: continue
        if root not in p.parents or not p.is_file(): raise Fail('worker_dependency_missing')
        seen.add(p);raw=p.read_bytes();result.update(str(p.relative_to(root)).encode());result.update(raw)
        for name in sorted(re.findall(r"(?:from\s+|import\s*\(\s*)['\"]((?:\./)[^'\"]+\.mjs)['\"]",raw.decode()),reverse=True):
            stack.append(p.parent/name)
    return result.hexdigest()
def mount_source(container):
    target='/app/omniroute-door.mjs' if container=='rovor-owner-owner-console-1' else '/app'
    source=command(['docker','inspect','--format','{{range .Mounts}}{{if eq .Destination "'+target+'"}}{{.Source}}{{end}}{{end}}',container])
    if not source: raise Fail('worker_mount_missing')
    return str(Path(source).parent) if target.endswith('.mjs') else source
def compose_update(service,release,backup):
    project='worker' if service=='worker' else 'owner'
    override=ROOT/(project+'-local-hud.override.yml')
    backup[service]=override.read_bytes()
    source=release/'integrations/hud-cloud'
    destination='/app'
    if service=='owner-console': source=source/'omniroute-door.mjs';destination='/app/omniroute-door.mjs'
    override.write_text("services:\n  "+service+":\n    environment:\n      ROVOR_VPS_HUD_LOCAL: '1'\n    volumes:\n      - "+str(source)+":"+destination+":ro\n")
    command(['docker','compose','-f',str(ROOT/(project+'-compose.yaml')),'-f',str(override),'config','-q'])
    command(['docker','compose','-f',str(ROOT/(project+'-compose.yaml')),'-f',str(override),'up','-d','--no-deps','--force-recreate',service],timeout=90)
def worker_ready():
    for _ in range(15):
        state=command(['docker','inspect','--format','{{.State.Running}} {{.RestartCount}}',WORKER])
        if state=='true 0':
            log=command(['docker','logs','--since','60s',WORKER])
            if 'worker_contact_confirmed' in log: return True
        time.sleep(2)
    return False
def release_mount_path(source):
    # A file bind (owner-console) is one level deeper than a directory
    # bind. Walk the full path, not a fixed number of parents.
    root=(ROOT/'hud-releases').resolve()
    path=Path(source).resolve()
    try: parts=path.relative_to(root).parts
    except ValueError:return None
    if not parts or not SHA.fullmatch(parts[0]):raise Fail('worker_mount_missing')
    return root/parts[0]
def inspect_mount(container,destination):
    source=command(['docker','inspect','--format','{{range .Mounts}}{{if eq .Destination "'+destination+'"}}{{.Source}}{{end}}{{end}}',container])
    if not source or not Path(source).is_absolute():raise Fail('worker_mount_missing')
    return source
def rollback_containers():
    rows=command(['docker','ps','-a','--filter','name=rovor-hud-rollback-','--format','{{.CreatedAt}}\t{{.Names}}'])
    rollback=[]
    for row in rows.splitlines():
        created, _, name=row.partition('\t')
        if re.fullmatch(r'rovor-hud-rollback-[1-9][0-9]*', name):rollback.append((created,name))
    return [name for _,name in sorted(rollback,reverse=True)]
def mounted_release_dirs(rollbacks=()):
    # Unknown inspection results must prevent destructive cleanup. Mounts
    # may still work inside Docker long after a host path is removed.
    keep=set()
    for container,dest in ((WORKER,'/app'),(OWNER,'/app/omniroute-door.mjs'),(HUD,'/app'),*((name,'/app') for name in rollbacks)):
        release=release_mount_path(inspect_mount(container,dest))
        if release is not None:keep.add(release)
    return keep
def retain():
    # Bound disk growth without deleting any mounted release or retained
    # rollback. An unconfirmed Docker inspection is not proof of safety.
    releases=ROOT/'hud-releases'
    if not releases.is_dir():return
    rollback=rollback_containers()
    keep=mounted_release_dirs(rollback[:KEEP_ROLLBACKS])
    marker=ROOT/'current-hud-release'
    if marker.is_file():
        live=marker.read_text().strip()
        if SHA.fullmatch(live):keep.add(releases/live)
    sha_dirs=sorted((p for p in releases.iterdir() if p.is_dir() and not p.is_symlink() and SHA.fullmatch(p.name)), key=lambda p:p.stat().st_mtime, reverse=True)
    keep_names={p.name for p in keep if p.parent==releases.resolve() or p.parent==releases}
    # Remove expired rollback containers first; if removal is unconfirmed,
    # keep their source directories as well rather than breaking rollback.
    for name in rollback[KEEP_ROLLBACKS:]:
        if not command(['docker','rm','-f',name],timeout=30,check=False):
            path=release_mount_path(inspect_mount(name,'/app'))
            if path is not None:keep_names.add(path.name)
    for path in sha_dirs:
        if path.name in keep_names or len(keep_names)<KEEP_RELEASES:
            keep_names.add(path.name)
    for path in sha_dirs:
        if path.name not in keep_names:shutil.rmtree(path,ignore_errors=True)
    backups=sorted(releases.glob('pre-*.sqlite'),key=lambda p:p.stat().st_mtime,reverse=True)
    for path in backups[KEEP_BACKUPS:]:
        try:path.unlink()
        except OSError:pass
def recover_missing_mounted_release(source,entry,reviewed_sha):
    # Restore only an entirely missing, exact historical release tree from
    # which an existing protected container is already mounted. Require
    # independent ancestry; never infer code from a container's output or
    # overwrite an existing checkout, database, configuration or credential.
    root=release_mount_path(source)
    if root is None or root.exists() or root.is_symlink() or Path(source).resolve()!=root/'integrations/hud-cloud':
        raise Fail('worker_dependency_missing')
    if not ancestor(root.name,reviewed_sha):raise Fail('worker_dependency_missing')
    with tempfile.TemporaryDirectory(prefix='restore-mounted-',dir=root.parent) as temp:
        restored=Path(temp)/'checkout'
        command(['git','clone','--quiet','--depth','1','--filter=blob:none','--sparse',REPO,str(restored)],timeout=150)
        if command(['git','-C',str(restored),'rev-parse','HEAD'])!=root.name:
            command(['git','-C',str(restored),'fetch','--quiet','--depth','1','origin',root.name],timeout=150)
            command(['git','-C',str(restored),'checkout','--quiet','--detach',root.name],timeout=60)
        if command(['git','-C',str(restored),'rev-parse','HEAD'])!=root.name:raise Fail('candidate_head_mismatch')
        command(['git','-C',str(restored),'sparse-checkout','set','integrations/hud-cloud'],timeout=150)
        graph_digest(restored/'integrations/hud-cloud',entry)
        command(['chmod','-R','a+rX',str(restored/'integrations/hud-cloud')])
        # Recreating a deleted host path does not replace the old bind mount
        # held by an existing Docker container. Leave durable proof that this
        # tree was restored; a later protected activation must remount it
        # even when every source byte matches the new candidate.
        (restored/RESTORED_MOUNT).write_text(root.name)
        if root.exists() or root.is_symlink():raise Fail('worker_dependency_missing')
        os.rename(restored,root)
def mounted_graph_state(container,entry,reviewed_sha):
    source=mount_source(container)
    try:digest=graph_digest(source,entry)
    except Fail as error:
        if str(error)!='worker_dependency_missing':raise
        recover_missing_mounted_release(source,entry,reviewed_sha)
        digest=graph_digest(source,entry)
    root=release_mount_path(source)
    restored=root is not None and (root/RESTORED_MOUNT).is_file()
    return digest,restored
def mounted_graph_digest(container,entry,reviewed_sha):
    return mounted_graph_state(container,entry,reviewed_sha)[0]
def install_deployer(release):
    # The protected host runs a stable libexec copy. Refresh it from the
    # exact reviewed release so retention and later deploy fixes stay live.
    source=release/'integrations/hud-cloud/vps-runtime/deploy-reviewed-release.py'
    dest=Path('/usr/local/libexec/rovor-hud-deploy-reviewed-release')
    if not source.is_file() or not dest.parent.is_dir(): return
    tmp=dest.with_name(dest.name+'.new')
    tmp.write_bytes(source.read_bytes()); os.chmod(tmp,0o755); os.replace(tmp,dest)
def restore_compose(service,original):
    project='worker' if service=='worker' else 'owner'
    override=ROOT/(project+'-local-hud.override.yml');override.write_bytes(original)
    command(['docker','compose','-f',str(ROOT/(project+'-compose.yaml')),'-f',str(override),'up','-d','--no-deps',service],timeout=90,check=False)
def activate(release,sha,rid):
    if int(tool(release,'active',DB))!=0: raise Wait('active_work_preserved')
    eligible_release(sha)
    old='rovor-hud-rollback-'+str(rid)
    new_modules=release/'integrations/hud-cloud'
    # Verify the candidate graph before any restoration; never pass an
    # incomplete candidate or restart a worker merely to discover its source.
    candidate_worker=graph_digest(new_modules,'railway-worker.mjs')
    candidate_door=graph_digest(new_modules,'omniroute-door.mjs')
    mounted_worker,restored_worker=mounted_graph_state(WORKER,'railway-worker.mjs',sha)
    mounted_door,restored_door=mounted_graph_state(OWNER,'omniroute-door.mjs',sha)
    changed_worker=restored_worker or mounted_worker!=candidate_worker
    changed_door=restored_door or mounted_door!=candidate_door
    paused=stopped=renamed=new=worker_stopped=False; compose_backups={}
    backup=ROOT/'hud-releases'/('pre-'+sha+'-'+str(rid)+'-'+str(time.time_ns())+'.sqlite')
    try:
        command(['docker','pause',WORKER]);paused=True
        if int(tool(release,'active',DB))!=0: raise Wait('active_work_preserved')
        # Snapshot while the live HUD is still serving; rollback restarts that
        # same container and database, so the copy does not need a stop first.
        tool(release,'clone',DB,backup)
        command(['docker','stop','-t','15',HUD],timeout=25);stopped=True
        if int(tool(release,'active',DB))!=0: raise Wait('work_started_during_drain')
        tool(release,'schema',DB,release/'integrations/hud-cloud/schema.sql')
        if changed_worker:
            command(['docker','unpause',WORKER]);paused=False
            command(['docker','stop','-t','15',WORKER],timeout=25);worker_stopped=True
        command(['docker','rename',HUD,old]);renamed=True
        # One-vCPU production host: measured 0.65 cap throttled active
        # periods; bounded 0.80 trial reduced throttle time without OOM or
        # failed gateway health. Keep an explicit cap and existing isolation.
        command(['docker','run','-d','--name',HUD,'--restart','unless-stopped','--network','rovor-private','--memory','384m','--cpus','0.8','--cap-drop','ALL','--security-opt','no-new-privileges','--read-only','--tmpfs','/tmp:rw,noexec,nosuid,size=32m','--log-driver','json-file','--log-opt','max-size=10m','--log-opt','max-file=3','-e','ROVOR_HUD_PRIVATE_CONTAINER=1','-e','ROVOR_HUD_ACTIVE=1','-e','ROVOR_HUD_D1_FENCE_VERIFIED=1','-e','ROVOR_HUD_RELEASE_SHA='+sha,'-v',str(release)+':/app:ro','-v',str(PRIVATE)+':/private:rw',IMAGE,'node','/app/integrations/hud-cloud/vps-runtime/container-entry.mjs'],timeout=30);new=True
        if not health(sha): raise Fail('release_readback_failed')
        # Do not restore an older data snapshot after any new runtime could
        # have accepted a write. The same live SQLite file is retained.
        if changed_worker:
            compose_update('worker',release,compose_backups);worker_stopped=False
            if not worker_ready(): raise Fail('worker_readback_failed')
        elif paused: command(['docker','unpause',WORKER]);paused=False
        if changed_door: compose_update('owner-console',release,compose_backups)
        # Commit exact live evidence only after the serving runtime and
        # changed worker are healthy. The marker rename is the commit point:
        # no fallible housekeeping belongs inside the rollback transaction.
        commit_activation(sha)
    except Exception:
        if new: command(['docker','rm','-f',HUD],timeout=30,check=False)
        if renamed: command(['docker','rename',old,HUD],check=False)
        if stopped: command(['docker','start',HUD],check=False)
        for service,original in compose_backups.items(): restore_compose(service,original)
        if worker_stopped and 'worker' not in compose_backups: command(['docker','start',WORKER],check=False)
        if paused: command(['docker','unpause',WORKER],check=False)
        raise
    # The live release is already committed. A disk cleanup or libexec
    # refresh failure must never stop a healthy worker or falsify its marker.
    # main() retries both on the next existing scheduler invocation.
    for housekeeping in (lambda:install_deployer(release),retain):
        try: housekeeping()
        except Exception: pass
def atomic_text(path,value):
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(mode='w',dir=path.parent,prefix='.'+path.name+'-',delete=False) as f:
            tmp=Path(f.name);f.write(value);f.flush();os.fsync(f.fileno())
        os.replace(tmp,path)
    except Exception:
        if tmp is not None:
            try:tmp.unlink(missing_ok=True)
            except OSError:pass
        raise
def commit_activation(sha):
    stamp=ROOT/LAST_ACTIVATION
    prior=stamp.read_text() if stamp.is_file() else None
    atomic_text(stamp,str(int(time.time())))
    try:
        atomic_text(ROOT/'current-hud-release',sha)
    except Exception:
        # Marker publication failed, so activate() will restore the prior
        # containers. Restore pacing too; never replace the live database.
        try:
            if prior is None:stamp.unlink(missing_ok=True)
            else:atomic_text(stamp,prior)
        except OSError:pass
        raise
def live_sha():
    marker=ROOT/'current-hud-release'
    if not marker.is_file(): return None
    live=marker.read_text().strip()
    return live if SHA.fullmatch(live) else None
def activation_age():
    stamp=ROOT/LAST_ACTIVATION
    if not stamp.is_file(): return None
    try: last=int(stamp.read_text().strip())
    except ValueError: return None
    return time.time()-last
def interval_blocked():
    age=activation_age()
    return age is not None and age<MIN_DEPLOY_INTERVAL
def in_coalesce_grace():
    age=activation_age()
    return age is not None and MIN_DEPLOY_INTERVAL<=age<MIN_DEPLOY_INTERVAL+COALESCE_GRACE
def verified_tip_pending(sha,tip):
    if not SHA.fullmatch(tip or '') or tip==sha:return False
    path=SPOOL/'pending'/(tip+'.json')
    if not path.is_file():return False
    try:
        candidate,rid=request(path)
        if candidate!=tip or not ancestor(sha,candidate):return False
        verify(candidate,rid)
        return True
    except (Wait,Fail,OSError,ValueError):return False
def refresh_installed_deployer():
    live=live_sha()
    if live: install_deployer(ROOT/'hud-releases'/live)
# Docker's restart policy covers process exit, not a running unhealthy gateway.
# The already-installed host timer invokes this before any GitHub/release work.
# No new service, network request, inference, DB access or owner dependency.
OMNIROUTE_CONTAINER='rovor-private-omniroute-1'
OMNIROUTE_HEALTH_STATE=Path('/run/rovor-omniroute-deployer-recovery.json')
OMNIROUTE_OBSERVE=120
OMNIROUTE_MAX_OBSERVATION_GAP=90
OMNIROUTE_COOLDOWN=600
OMNIROUTE_EXTERNAL_GUARD='/usr/local/sbin/rovor-omniroute-health-guard'
def external_omniroute_guard():
    # A separately installed, already loaded ExecStartPre guard takes
    # precedence; never have two watchdogs independently restart a gateway.
    if not os.access(OMNIROUTE_EXTERNAL_GUARD,os.X_OK):return False
    try:
        loaded=command(['systemctl','show','rovor-hud-release.service','--property=ExecStartPre','--value'],timeout=3)
        return OMNIROUTE_EXTERNAL_GUARD in loaded
    except Exception:return True
def unhealthy_omniroute():
    fmt='{{.Id}}|{{.State.StartedAt}}|{{.State.Status}}|{{.State.Health.Status}}|{{.State.Health.FailingStreak}}|{{.HostConfig.RestartPolicy.Name}}'
    try:
        fields=command(['docker','inspect','--format',fmt,OMNIROUTE_CONTAINER],timeout=5).split('|')
        if len(fields)!=6:return None
        cid,started,status,health,failures,policy=fields
        if not re.fullmatch(r'[a-f0-9]{64}',cid) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}(?:\.[0-9]{1,9})?Z',started):return None
        if status!='running' or health!='unhealthy' or policy!='unless-stopped' or not failures.isdigit() or int(failures)<8:return None
        return cid,started
    except Exception:return None
def omniroute_recovery_tick(state_path=OMNIROUTE_HEALTH_STATE,now=None):
    if external_omniroute_guard():return 'external_guard'
    now=time.monotonic() if now is None else now
    if not isinstance(now,(int,float)) or not 0<=now<float('inf'):return 'unknown'
    state={}
    try:
        if state_path.is_symlink() or not state_path.is_file():
            if state_path.exists() or state_path.is_symlink():return 'state_unavailable'
        else:
            if state_path.stat().st_size>512:raise ValueError()
            state=json.loads(state_path.read_text())
            if not isinstance(state,dict):raise ValueError()
            for key in ('first','last','attempt'):
                value=state.get(key)
                if value is not None and (type(value) not in (int,float) or not 0<=value<=now):raise ValueError()
    except (OSError,ValueError,TypeError):
        # Corrupt or clock-inconsistent state never grants an immediate retry.
        state={'attempt':now}
    sample=unhealthy_omniroute()
    attempt=state.get('attempt')
    if sample is None:
        # Healthy, starting, stopped, unknown and failed inspect all break
        # continuous unhealthy observation. Keep a known restart cooldown.
        if state.get('id') or state.get('first') is not None:atomic_text(state_path,json.dumps({'attempt':attempt}))
        return 'not_unhealthy'
    cid,started=sample
    same=state.get('id')==cid and state.get('started')==started
    first,last=state.get('first'),state.get('last')
    if not same or first is None or last is None or not first<=last<=now or now-last>OMNIROUTE_MAX_OBSERVATION_GAP:
        first=now
    observed={'id':cid,'started':started,'first':first,'last':now,'attempt':attempt}
    atomic_text(state_path,json.dumps(observed))
    if now-first<OMNIROUTE_OBSERVE:return 'observing'
    if attempt is not None and now-attempt<OMNIROUTE_COOLDOWN:return 'cooldown'
    # Recheck exact generation immediately before the bounded recovery. Save
    # attempt before the external action; an uncertain restart stays cooled down.
    if unhealthy_omniroute()!=sample:
        atomic_text(state_path,json.dumps({'attempt':attempt}))
        return 'changed'
    observed['attempt']=now
    atomic_text(state_path,json.dumps(observed))
    try:
        command(['docker','restart','--time','10',cid],timeout=25)
        print('omniroute_host_recovery_requested',flush=True)
        return 'restart_requested'
    except Exception:
        print('omniroute_host_recovery_unconfirmed',flush=True)
        return 'restart_unconfirmed'

def main():
    # An unhealthy gateway must recover even if no release or model job is
    # queued. Host recovery is best-effort and cannot block the release lane.
    if ROOT==Path('/opt/rovor/runtime'):
        try: omniroute_recovery_tick()
        except Exception: print('omniroute_host_recovery_unavailable',flush=True)
    # Newest pending first. A newer SHA whose safety checks are still running
    # must not block an older already-tested ancestor from activating.
    try: retain()
    except Exception: pass
    try: refresh_installed_deployer()
    except Exception: pass
    waiting=False
    pending=sorted((SPOOL/'pending').glob('*.json'),key=lambda x:x.stat().st_mtime,reverse=True)
    live=live_sha()
    # Hold a healthy live HUD through the minimum interval so burst merges
    # cannot restart the employee site every few minutes. An unhealthy live
    # release still activates immediately.
    if live and interval_blocked() and health(live):
        for path in pending:
            try: sha,rid=request(path)
            except Exception: continue
            if sha!=live:
                # The actual healthy mounted descendant can satisfy an
                # older exact request without another restart. Prove the
                # ancestry and its own protected run; never infer exact
                # activation or mark a divergent/unverified request done.
                try:
                    if ancestor(sha,live):
                        verify_protected_run(sha,rid)
                        status(sha,rid,'superseded','included_in_live_descendant');path.unlink()
                        continue
                except (Wait,Fail): pass
                status(sha,rid,'waiting_idle','deploy_interval'); waiting=True
        if waiting:return
        pending=[path for path in pending if path.is_file()]
    if not pending:return
    # An old workflow retry may have a newer filesystem timestamp than a
    # newer exact main candidate. Prefer the current main request, then
    # preserve existing ordering. Every candidate still needs verification.
    tip=None
    if live:
        try:tip=head()
        except (Wait,Fail):pass
    if tip:pending.sort(key=lambda path:path.name!=tip+'.json')
    healthy_grace=bool(live and in_coalesce_grace() and health(live))
    for path in pending:
        try: sha,rid=request(path)
        except Exception: continue
        try:
            verify(sha,rid)
            if live_sha()==sha:
                if not health(sha): raise Fail('current_release_unhealthy')
            else:
                if healthy_grace and tip and sha!=tip:
                    raise Wait('coalescing_newer_main')
                status(sha,rid,'staging');release=prepare(sha,rid)
                # Staging can outlast another main workflow. Recheck a newly
                # queued, independently verified descendant before restarting.
                try:latest=head() if live else sha
                except (Wait,Fail):raise Wait('github_head_unavailable')
                # Only coalesce within the bounded healthy grace. Otherwise
                # a stream of verified newer commits could starve every staged
                # ancestor (or an unhealthy live HUD) indefinitely. Activation
                # still rechecks main/live ancestry and active-work preservation.
                if healthy_grace and in_coalesce_grace() and sha!=latest:
                    if verified_tip_pending(sha,latest):
                        status(sha,rid,'waiting_idle','newer_verified_release_pending')
                        return
                    raise Wait('coalescing_newer_main')
                activate(release,sha,rid)
            status(sha,rid,'complete');path.unlink();return
        except Wait as e:
            status(sha,rid,'waiting_idle',str(e));waiting=True;continue
        except Fail as e:
            reason=str(e)
            if reason=='superseded_by_main':
                # A late, independently tested run can arrive after a newer
                # healthy descendant has already mounted, even outside the
                # minimum interval. Record inclusion, never a downgrade.
                try:
                    mounted=live_sha()
                    if mounted and mounted!=sha and ancestor(sha,mounted) and health(mounted):
                        verify_protected_run(sha,rid)
                        status(sha,rid,'superseded','included_in_live_descendant');path.unlink();continue
                except Wait as pending_verification:
                    status(sha,rid,'waiting_idle',str(pending_verification));waiting=True;continue
                except Fail:pass
            status(sha,rid,'superseded' if reason=='superseded_by_main' else 'failed',reason);path.unlink()
        except Exception:
            status(sha,rid,'failed','unexpected_release_failure');path.unlink()
    if waiting:return

if __name__=='__main__': main()
