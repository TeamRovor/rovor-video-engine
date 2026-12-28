import importlib.util
import pathlib
import tempfile
import unittest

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
    def test_private_output_profiles(self):
        self.assertTrue(runner.output_valid(b"day,task\n1,Plan\n2,Review\n","csv"))
        self.assertFalse(runner.output_valid(b"day,task\n1,=1+2\n","csv"))
        self.assertFalse(runner.output_valid(b"day,task\n1\n","csv"))
        self.assertTrue(runner.output_valid(b"<!doctype html><html><head><meta charset='utf-8'><title>Plan</title><style>body{color:#111}</style></head><body><h1>Plan</h1><p>Launch</p></body></html>","html"))
        self.assertFalse(runner.output_valid(b"<html><body><img src='https://example.invalid'></body></html>","html"))
        self.assertFalse(runner.output_valid(b"<html><head><style>body{background:url(https://example.invalid)}</style></head></html>","html"))
        self.assertTrue(runner.output_valid(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect width="20" height="20" fill="red"/></svg>',"svg"))
        self.assertFalse(runner.output_valid(b'<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.invalid"/></svg>',"svg"))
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

    def test_browser_verify_broker_contract_and_nonce_reuse(self):
        with tempfile.TemporaryDirectory() as d:
            calls=[]
            def fake_browser(job,payload,runtime):
                calls.append((job,payload["target_mode"],payload["target"]))
                return {"format":runner.BROWSER_FORMAT,"job_id":job,"state":"passed","model_calls":0,"failures":[],"warnings":[]}
            bot=runner.Broker(pathlib.Path(d)/"runs.db",IMAGE,d,browser_execute=fake_browser)
            req={"format":runner.BROWSER_FORMAT,"op":"verify","job_id":"f"*64,"target_mode":"public_https","target":"https://www.rovordigital.com/"}
            first=bot.handle(req)
            self.assertEqual(first["state"],"passed")
            self.assertEqual(bot.handle(req),first)
            self.assertEqual(len(calls),1)
            conflict={**req,"target":"https://rovordigital.com/"}
            self.assertEqual(bot.handle(conflict)["error"],"nonce_conflict")
            self.assertEqual(bot.handle({**req,"job_id":"0"*64,"target":"https://evil.example/"})["error"],"invalid_request")
            self.assertEqual(bot.handle({**req,"job_id":"1"*64,"target":"http://www.rovordigital.com/"})["error"],"invalid_request")
            self.assertEqual(bot.handle({**req,"job_id":"2"*64,"target_mode":"local_dir","dir":"website/public","target":"../secret.html"})["error"],"invalid_request")
            (pathlib.Path(d)/"STOP").write_text("1",encoding="utf-8")
            self.assertEqual(bot.handle({**req,"job_id":"3"*64})["state"],"stopped")
            self.assertEqual(len(calls),1)
            bot.db.close()

if __name__=="__main__":unittest.main()
