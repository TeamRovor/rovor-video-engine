import importlib.util
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("runner",ROOT/"integrations/hud-cloud/vps-sandbox/runner.py")
runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
IMAGE="sha256:"+"a"*64

class SandboxTests(unittest.TestCase):
    def test_bounded_general_formatting_and_default_deny(self):
        self.assertTrue(runner.source_valid("import csv, io\nb=io.StringIO()\nw=csv.writer(b)\nw.writerow(['day','task'])\nfor day in range(1,8): w.writerow([day,'Prepare creative'])\nprint(b.getvalue(),end='')"))
        self.assertTrue(runner.source_valid("from math import sqrt\nprint(sqrt(9))"))
        self.assertTrue(runner.source_valid("import csv, io\noutput=io.StringIO()\nwriter=csv.writer(output, quoting=csv.QUOTE_MINIMAL)\nwriter.writerow(['day','task'])\nprint(output.getvalue(),end='')"))
        self.assertFalse(runner.source_valid("import pathlib"))
        self.assertFalse(runner.source_valid("from csv import unknown"))
        self.assertFalse(runner.source_valid("import csv\nprint(csv.unknown)"))
        self.assertFalse(runner.source_valid("print('a'.__class__)"))
        self.assertFalse(runner.source_valid("open('/tmp/private')"))
    def test_media_nonce_requires_exact_hashed_original_inputs(self):
        import base64
        v=b"\x00\x00\x00\x18ftyp"+b"x"*5000
        a=b"RIFF"+b"\x00"*4+b"WAVE"+b"\x00"*(441044-12)
        calls=[]
        with tempfile.TemporaryDirectory() as d:
            def execute(image,job,video,audio,runtime):
                calls.append(job);self.assertEqual(video,v);self.assertEqual(audio,a);return v,None
            bot=runner.Broker(pathlib.Path(d)/"runs.db",IMAGE,d,media_execute=execute,media_image=IMAGE)
            body={"format":runner.MEDIA_FORMAT,"op":"mux","job_id":"8"*32,"video_sha256":runner.digest(v),"audio_sha256":runner.digest(a),"video_b64":base64.b64encode(v).decode(),"audio_b64":base64.b64encode(a).decode()}
            self.assertEqual(bot.handle({**body,"video_sha256":"9"*64})["error"],"invalid_media_request")
            output=bot.handle(body);self.assertEqual(output["state"],"complete");self.assertEqual(bot.handle(body),output);self.assertEqual(calls,["8"*32])
            bot.db.close()
    def test_graphics_exact_brand_recipe_and_durable_nonce(self):
        calls=[]
        with tempfile.TemporaryDirectory() as d:
            def render(image,job):
                calls.append(job);return {'bytes':5000},None
            bot=runner.Broker(pathlib.Path(d)/"runs.db",IMAGE,d,graphics_image=IMAGE,graphics_execute=render)
            req={"format":runner.GRAPHICS_FORMAT,"op":"render","job_id":"9"*32,"recipe":runner.GRAPHICS_RECIPE,"brand_sha256":runner.GRAPHICS_MARK_SHA}
            self.assertEqual(bot.handle({**req,"brand_sha256":"0"*64})["error"],"invalid_graphics_request")
            result=bot.handle(req);self.assertEqual(result["state"],"complete");self.assertEqual(bot.handle(req),result);self.assertEqual(calls,["9"*32])
            bot.db.close()
    def test_commercial_contract_advertised_only_for_exact_installed_renderer(self):
        calls=[]
        with tempfile.TemporaryDirectory() as d:
            def render(image,job,recipe):
                calls.append((job,recipe));return {'bytes':5000},None
            bot=runner.Broker(pathlib.Path(d)/"runs.db",IMAGE,d,graphics_image=IMAGE,graphics_execute=render)
            req={"format":runner.GRAPHICS_FORMAT,"op":"render","job_id":"7"*32,"recipe":runner.COMMERCIAL_RECIPE,"brand_sha256":runner.GRAPHICS_MARK_SHA}
            from unittest.mock import patch
            with patch.object(runner,'commercial_source_ready',return_value=False):
                self.assertNotIn("commercial_graphics_v1",bot.handle({"format":runner.FORMAT,"op":"hello"}))
                self.assertEqual(bot.handle(req)["error"],"graphics_unavailable")
                self.assertEqual(calls,[])
            with patch.object(runner,'commercial_source_ready',return_value=True):
                self.assertTrue(bot.handle({"format":runner.FORMAT,"op":"hello"})["commercial_graphics_v1"])
                result=bot.handle(req);self.assertEqual(result["state"],"complete");self.assertEqual(result["recipe"],runner.COMMERCIAL_RECIPE)
                self.assertEqual(bot.handle(req),result);self.assertEqual(calls,[("7"*32,runner.COMMERCIAL_RECIPE)])
            bot.db.close()
    def test_private_output_profiles(self):
        self.assertTrue(runner.output_valid(b"day,task\n1,Plan\n2,Review\n","csv"))
        self.assertFalse(runner.output_valid(b"day,task\n1,=1+2\n","csv"))
        self.assertFalse(runner.output_valid(b"day,task\n1\n","csv"))
        self.assertTrue(runner.output_valid(b"<!doctype html><html><head><meta charset='utf-8'><title>Plan</title><style>body{color:#111}</style></head><body><h1>Plan</h1><p>Launch</p></body></html>","html"))
        self.assertFalse(runner.output_valid(b"<html><body><img src='https://example.invalid'></body></html>","html"))
        self.assertFalse(runner.output_valid(b"<html><head><style>body{background:url(https://example.invalid)}</style></head></html>","html"))
        self.assertTrue(runner.output_valid(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect width="20" height="20" fill="red"/></svg>',"svg"))
        self.assertFalse(runner.output_valid(b'<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid"/></svg>',"svg"))
    def test_inert_svg_letter_spacing_requires_a_bounded_numeric_value(self):
        def svg(value):
            return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><text letter-spacing="'+value+'">STUDIO</text></svg>').encode()
        for value in ("2","1.5","-0.2px","normal","0"):
            self.assertTrue(runner.output_valid(svg(value),"svg"))
        for value in ("url(#x)","calc(1px)","1000000","NaN","javascript:evil"):
            self.assertFalse(runner.output_valid(svg(value),"svg"))
        self.assertFalse(runner.output_valid(b'<svg xmlns="http://www.w3.org/2000/svg"><text style="text-transform:uppercase">a</text></svg>',"svg"))
    def test_exact_docker_contract_and_durable_no_replay(self):
        with tempfile.TemporaryDirectory() as d:
            path=pathlib.Path(d)/"source.py"
            args=runner.command(IMAGE,"1"*32,path)
            for flag in ("--pull=never","--network=none","--ipc=none","--read-only","--user=65534:65534","--cap-drop=ALL","--security-opt=no-new-privileges=true","--memory=96m","--memory-swap=96m","--cpus=0.5","--pids-limit=16","--log-driver=none","--entrypoint=/usr/bin/timeout"):
                self.assertIn(flag,args)
            self.assertEqual(len([v for v in args if v.startswith("--mount=")]),1)
            self.assertIn("readonly",next(v for v in args if v.startswith("--mount=")))
            self.assertEqual(args[-8:],["-s","KILL","6","/usr/local/bin/python3","-I","-B","-S","/job.py"])
            calls=[]
            def fake(image,job,code,runtime):
                calls.append((image,job,code));return b"day,task\n1,Plan\n",None
            db=pathlib.Path(d)/"attempts.sqlite"
            bot=runner.Broker(db,IMAGE,d,fake)
            code="print('day,task\\n1,Plan')";sha=runner.digest(code.encode())
            body={"format":runner.FORMAT,"op":"execute","job_id":"1"*32,"code":code,"code_sha256":sha,"artifact_type":"csv"}
            a=bot.handle(body);self.assertEqual(a["state"],"complete");self.assertEqual(a["sha256"],runner.digest(b"day,task\n1,Plan\n"))
            self.assertEqual(bot.handle(body),a);bot.db.close()
            other=runner.Broker(db,IMAGE,d,fake);self.assertEqual(other.handle(body),a);self.assertEqual(len(calls),1)
            other.db.execute("INSERT INTO runs VALUES(?,?,?,NULL)",("2"*32,sha,"csv"))
            self.assertEqual(other.handle({**body,"job_id":"2"*32})["state"],"uncertain");self.assertEqual(len(calls),1)
            other.db.close()

    def test_exact_two_file_worktree_and_durable_receipt(self):
        spec=importlib.util.spec_from_file_location("repo_worktree",ROOT/"integrations/hud-cloud/vps-sandbox/repo-worktree.py")
        worktree=importlib.util.module_from_spec(spec);spec.loader.exec_module(worktree)
        content="Status: pending";old=worktree.blob(content.encode())
        files=[{"path":name,"blob_sha":old,"content":content,"before":"pending","after":"confirmed"} for name in ("business/a.md","design/b.md")]
        payload={"format":worktree.FORMAT,"job_id":"a"*64,"base_commit":"b"*40,"files":files}
        expected=worktree.worktree(payload)
        self.assertEqual(len(expected["changes"]),2)
        self.assertEqual(expected["changes"][0]["new_blob_sha"],worktree.blob(b"Status: confirmed"))
        with self.assertRaises(ValueError):worktree.worktree({**payload,"files":[{**files[0],"path":"business/../secrets.md"},files[1]]})
        with self.assertRaises(ValueError):worktree.worktree({**payload,"files":[{**files[0],"content":"changed"},files[1]]})
        with tempfile.TemporaryDirectory() as d:
            calls=[]
            def execute(image,job,request,runtime):
                calls.append(job);return worktree.worktree(request)
            bot=runner.Broker(pathlib.Path(d)/"runs.db",IMAGE,d,repo_execute=execute)
            request={**payload,"op":"verify"}
            self.assertEqual(bot.handle(request),expected)
            self.assertEqual(bot.handle(request),expected)
            self.assertEqual(bot.handle({**request,"files":[{**files[0],"after":"other"},files[1]]})["error"],"nonce_conflict")
            self.assertEqual(calls,["a"*64])
            bot.db.close()

    def test_grown_chat_source_worktree_matches_existing_authorized_capacity(self):
        spec=importlib.util.spec_from_file_location("repo_worktree",ROOT/"integrations/hud-cloud/vps-sandbox/repo-worktree.py")
        worktree=importlib.util.module_from_spec(spec);spec.loader.exec_module(worktree)
        prefix="dashboard/command-center/native-v8-9/"
        chat,workspace=prefix+"hud-chat.js",prefix+"operator-workspace.mjs"
        def entry(path,content,before,after):
            return {"path":path,"blob_sha":worktree.blob(content.encode()),"content":content,"before":before,"after":after}
        actual=[]
        for path in (chat,workspace):
            content=(ROOT/path).read_bytes().decode("utf-8")
            anchor=next(line for line in content.split("\n") if 20<=len(line.strip())<500 and content.count(line)==1)
            actual.append(entry(path,content,anchor,anchor+"\n// isolated verification only"))
        request={"format":worktree.FORMAT,"job_id":"a"*64,"base_commit":"b"*40,"files":actual}
        self.assertEqual(len(worktree.worktree(request)["changes"]),2)
        other=entry("business/notes.md","old","old","new")
        def bounded(path,size,after="UPDATE"):
            return entry(path,"x"*(size-6)+"MARKER","MARKER",after)
        self.assertEqual(len(worktree.worktree({**request,"files":[bounded(chat,400000),other]})["changes"]),2)
        for file in (bounded(chat,400001),bounded(chat,400000,"UPDATE!"),bounded(workspace,300001),bounded(workspace,300000,"UPDATE!")):
            with self.assertRaises(ValueError):
                worktree.worktree({**request,"files":[file,other]})

    def test_worktree_launch_reserves_authorized_chat_file_size_only_in_repo_sandbox(self):
        with tempfile.TemporaryDirectory() as d:
            with mock.patch.object(runner.subprocess,"run",return_value=mock.Mock(returncode=0,stdout=b"{}",stderr=b"")) as call:
                self.assertEqual(runner.run_repo_docker(IMAGE,"a"*64,{},d),{})
                args=call.call_args_list[0].args[0]
                self.assertIn("--ulimit=fsize=400000:400000",args)
                self.assertIn("--network=none",args)
                self.assertIn("--read-only",args)
                self.assertIn("--cap-drop=ALL",args)

    def test_exact_single_public_root_worktree(self):
        spec=importlib.util.spec_from_file_location("repo_worktree",ROOT/"integrations/hud-cloud/vps-sandbox/repo-worktree.py")
        worktree=importlib.util.module_from_spec(spec);spec.loader.exec_module(worktree)
        root="<html><p>Old public copy</p><form></form></html>"
        f={"path":"website/public/index.html","blob_sha":worktree.blob(root.encode()),"content":root,"before":"Old public copy","after":"New public copy"}
        payload={"format":worktree.FORMAT,"job_id":"c"*64,"base_commit":"d"*40,"files":[f]}
        receipt=worktree.worktree(payload)
        self.assertEqual(len(receipt["changes"]),1)
        self.assertEqual(receipt["changes"][0]["new_blob_sha"],worktree.blob(root.replace(f["before"],f["after"]).encode()))
        for files in ([{**f,"path":"website/public/employees/index.html"}],[{**f,"path":"business/notes.md"}],[f,{**f,"path":"business/notes.md"}],[f,{**f,"path":"website/public/_headers"}]):
            with self.assertRaises(ValueError):worktree.worktree({**payload,"files":files})

    def test_prior_receipts_never_exhaust_future_execution_and_low_disk_denies_only_new_nonce(self):
        with tempfile.TemporaryDirectory() as d:
            calls=[]
            def fake(image,job,code,runtime):
                calls.append(job)
                return b"day,task\n1,Plan\n",None
            bot=runner.Broker(pathlib.Path(d)/"attempts.sqlite",IMAGE,d,fake)
            code="print('day,task\\n1,Plan')";sha=runner.digest(code.encode())
            for i in range(513):
                bot.db.execute("INSERT INTO runs VALUES(?,?,?,?)",(format(i+1,"032x"),sha,"csv",'{"state":"failed"}'))
            request={"format":runner.FORMAT,"op":"execute","job_id":"f"*32,"code":code,"code_sha256":sha,"artifact_type":"csv"}
            with mock.patch.object(runner.shutil,"disk_usage",return_value=mock.Mock(free=2**30,total=10*2**30)):
                first=bot.handle(request)
                self.assertEqual(first["state"],"complete")
            self.assertEqual(bot.db.execute("SELECT count(*) FROM runs").fetchone()[0],514)
            with mock.patch.object(runner.shutil,"disk_usage",return_value=mock.Mock(free=10,total=10*2**30)):
                self.assertEqual(bot.handle(request),first)
                denial=bot.handle({**request,"job_id":"e"*32})
                self.assertEqual(denial["error"],"sandbox_storage_cap")
                self.assertEqual(len(calls),1)
                self.assertEqual(bot.db.execute("SELECT count(*) FROM runs").fetchone()[0],514)
            bot.db.close()

    def test_worktree_history_does_not_exhaust_new_verification(self):
        with tempfile.TemporaryDirectory() as d:
            calls=[]
            def fake(image,job,payload,runtime):
                calls.append(job)
                return {"format":runner.REPO_FORMAT,"job_id":job,"state":"complete"}
            bot=runner.Broker(pathlib.Path(d)/"attempts.sqlite",IMAGE,d,repo_execute=fake)
            bot.db.execute("CREATE TABLE repo_runs(id TEXT PRIMARY KEY,request_sha TEXT NOT NULL,result TEXT)")
            for i in range(129):
                bot.db.execute("INSERT INTO repo_runs VALUES(?,?,?)",(format(i+1,"064x"),"a"*64,'{"state":"failed"}'))
            request={"format":runner.REPO_FORMAT,"op":"verify","job_id":"f"*64,"base_commit":"d"*40,"files":[]}
            with mock.patch.object(runner.shutil,"disk_usage",return_value=mock.Mock(free=2**30,total=10*2**30)):
                first=bot.handle(request)
            self.assertEqual(first["state"],"complete")
            with mock.patch.object(runner.shutil,"disk_usage",return_value=mock.Mock(free=10,total=10*2**30)):
                self.assertEqual(bot.handle(request),first)
                self.assertEqual(bot.handle({**request,"job_id":"e"*64})["error"],"worktree_storage_cap")
            self.assertEqual(len(calls),1)
            self.assertEqual(bot.db.execute("SELECT count(*) FROM repo_runs").fetchone()[0],130)
            bot.db.close()

class VoiceBrokerTests(unittest.TestCase):
    def test_voice_nonce_and_fixed_protocol(self):
        import hashlib,base64
        calls=[]
        def fake(job,payload):
            calls.append((job,payload));return {'bytes':4844,'sha256':'a'*64,'content_b64':base64.b64encode(b'a'*4844).decode()},None
        with tempfile.TemporaryDirectory() as d:
            b=runner.Broker(pathlib.Path(d)/'voice.db',IMAGE,d,voice_execute=fake)
            t='Make your ideas move.';req={'format':runner.VOICE_FORMAT,'op':'execute','job_id':'a'*32,'text':t,'text_sha256':hashlib.sha256(t.encode()).hexdigest(),'voice':'Jasper','speed':.96}
            r=b.handle(req);self.assertEqual(r['state'],'complete');self.assertEqual(b.handle(req),r);self.assertEqual(len(calls),1)
            self.assertEqual(b.handle({**req,'voice':'Luna'})['error'],'voice_unconfirmed');self.assertEqual(len(calls),1)
            self.assertEqual(b.handle({**req,'job_id':'b'*32,'text':'bad','text_sha256':'0'*64})['error'],'invalid_voice_request')

if __name__=="__main__":unittest.main()
