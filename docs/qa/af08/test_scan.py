import copy, unittest
from unittest.mock import patch
import scan, audit

class GateTests(unittest.TestCase):
    def test_local_url(self): self.assertEqual(scan.checked_url('http://127.0.0.1:18710/api/health',{18710}),(18710,'/api/health'))
    def test_external_host(self):
        for url in ['https://example.test/','http://example.test:18710/','http://127.0.0.2:18710/','http://localhost:18710/','http://127.0.0.1:18712/']:
            with self.subTest(url=url),self.assertRaises(scan.Gate): scan.checked_url(url,{18710})
    def test_url_payload_denied(self):
        for url in ['http://127.0.0.1:18710/a?q=b','http://127.0.0.1:18710/a#b','http://user@127.0.0.1:18710/','http://127.0.0.1:18710/a/../b','http://127.0.0.1:18710/%2e']:
            with self.subTest(url=url),self.assertRaises(scan.Gate): scan.checked_url(url,{18710})
    def test_proxy_never_contacts_external(self):
        with patch('scan.request') as r:
            with self.assertRaises(scan.Gate): scan.Zap('test').traffic('https://example.test/',{18710})
            r.assert_not_called()
    def test_method_gate(self):
        with patch('scan.request') as r:
            with self.assertRaises(scan.Gate): scan.Zap('test').traffic('http://127.0.0.1:18710/',{18710},'CONNECT')
            r.assert_not_called()
    def test_asset_parser(self):
        p=scan.Assets(); p.feed('<script src="/assets/index-a.js"></script><link href="/assets/index-b.css"><script src="https://example.test/app.js"></script><link href="https://fonts.googleapis.com/css2">')
        self.assertEqual(p.paths,{'/assets/index-a.js','/assets/index-b.css'})
    def test_headers_sanitized(self): self.assertEqual(scan.clean_headers([('Set-Cookie','private'),('Authorization','secret'),('Cache-Control','no-store')]),{'cache-control':['no-store']})
    def test_duplicate_header_preserved(self): self.assertEqual(scan.clean_headers([('Cache-Control','no-store'),('cache-control','public')]),{'cache-control':['no-store','public']})
    def alert(self): return {'id':'1','pluginId':'10020','alertRef':'10020-1','alert':'Missing Anti-clickjacking Header','risk':'Medium','confidence':'Medium','method':'GET','url':'http://127.0.0.1:18709/','evidence':'not retained','attack':'not retained','requestHeader':'secret'}
    def test_alert_sanitized(self):
        result=scan.clean_alert(self.alert(),{18709},{(18709,'/')}); self.assertEqual(result['rule_id'],'10020'); self.assertNotIn('evidence',result); self.assertNotIn('attack',result); self.assertNotIn('requestHeader',result)
    def test_alert_scope(self):
        a=self.alert(); a['url']='https://example.test/'
        with self.assertRaises(scan.Gate): scan.clean_alert(a,{18709},{(18709,'/')})
    def test_alert_unplanned_path(self):
        a=self.alert(); a['url']='http://127.0.0.1:18709/other'
        with self.assertRaises(scan.Gate): scan.clean_alert(a,{18709},{(18709,'/')})
    def test_alert_invalid_risk(self):
        a=self.alert(); a['risk']='Unknown'
        with self.assertRaises(scan.Gate): scan.clean_alert(a,{18709},{(18709,'/')})
    def test_namespace_rejects_external_interface(self):
        with patch('scan.subprocess.check_output',return_value='1: lo: <UP>\n2: eth0: <UP>\n'):
            with self.assertRaises(scan.Gate): scan.namespace_gate()
    def test_namespace_rejects_default_route(self):
        with patch('scan.subprocess.check_output',side_effect=['1: lo: <UP>\n','default via 10.0.0.1\n']):
            with self.assertRaises(scan.Gate): scan.namespace_gate()
    def test_namespace_loopback(self):
        with patch('scan.subprocess.check_output',side_effect=['1: lo: <UP>\n','','']): scan.namespace_gate()

class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.port=18710; self.ports={self.port}; self.planned={(self.port,'/api/characters/me')}
        self.expected=scan.collections.Counter({('GET',self.port,'/api/characters/me',401):1})
    def msg(self,path='/api/characters/me',typ='1',method='GET',status=401,id='1'):
        return {'id':id,'type':typ,'requestHeader':f'{method} http://127.0.0.1:{self.port}{path} HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\n','responseHeader':f'HTTP/1.1 {status} Test\r\n','requestBody':'not retained'}
    def test_tree_ancestors(self):
        urls=[scan.origin(self.port)+p for p in ['/','/api','/api/characters','/api/characters/me']]
        real,tree=scan.tree_gate(urls,self.ports,self.planned); self.assertEqual(real,self.planned); self.assertEqual(len(tree),3)
    def test_tree_sibling_rejected(self):
        with self.assertRaises(scan.Gate): scan.tree_gate([scan.origin(self.port)+'/api/other'],self.ports,self.planned)
    def test_tree_missing_rejected(self):
        with self.assertRaises(scan.Gate): scan.tree_gate([scan.origin(self.port)+'/api'],self.ports,self.planned)
    def test_real_matrix(self):
        self.assertEqual(scan.message_gate([self.msg(),self.msg('/api',typ='0',id='2')],self.ports,self.planned,self.expected)[1:],(1,1))
    def test_real_parent_rejected(self):
        with self.assertRaises(scan.Gate): scan.message_gate([self.msg(),self.msg('/api',id='2')],self.ports,self.planned,self.expected)
    def test_temporary_sibling_rejected(self):
        with self.assertRaises(scan.Gate): scan.message_gate([self.msg(),self.msg('/api/other',typ='0',id='2')],self.ports,self.planned,self.expected)
    def test_wrong_method_rejected(self):
        with self.assertRaises(scan.Gate): scan.message_gate([self.msg(method='PUT')],self.ports,self.planned,self.expected)
    def test_wrong_status_rejected(self):
        with self.assertRaises(scan.Gate): scan.message_gate([self.msg(status=200)],self.ports,self.planned,self.expected)
    def test_duplicate_rejected(self):
        with self.assertRaises(scan.Gate): scan.message_gate([self.msg(),self.msg(id='2')],self.ports,self.planned,self.expected)
    def test_unknown_type_rejected(self):
        with self.assertRaises(scan.Gate): scan.message_gate([self.msg(typ='3')],self.ports,self.planned,self.expected)
    def test_origin_form(self):
        m=self.msg(); m['requestHeader']='GET /api/characters/me HTTP/1.1\r\nHost: 127.0.0.1:18710\r\n'; self.assertEqual(scan.message_gate([m],self.ports,self.planned,self.expected)[2],1)

class AuditTests(unittest.TestCase):
    def report(self): return {'auditReportVersion':2,'metadata':{'vulnerabilities':dict.fromkeys(['info','low','moderate','high','critical','total'],0)},'vulnerabilities':{}}
    def test_clean(self): self.assertEqual(audit.evaluate(self.report(),b'lock',0)['gate'],'PASS_FOR_LOCAL_TESTING')
    def test_high_blocks(self):
        a=self.report(); a['metadata']['vulnerabilities'].update(high=1,total=1); a['vulnerabilities']={'example':{'severity':'high'}}; self.assertEqual(audit.evaluate(a,b'lock',1)['gate'],'BLOCKED_HIGH_CRITICAL')
    def test_moderate_review(self):
        a=self.report(); a['metadata']['vulnerabilities'].update(moderate=1,total=1); a['vulnerabilities']={'example':{'severity':'moderate','via':[{'private':'not retained'}]}}; self.assertEqual(audit.evaluate(a,b'lock',1)['findings'],[{'package':'example','severity':'moderate'}])
    def test_bad_count(self):
        a=self.report(); a['metadata']['vulnerabilities']['total']=1
        with self.assertRaises(ValueError): audit.evaluate(a,b'lock',1)
    def test_bad_exit(self):
        with self.assertRaises(ValueError): audit.evaluate(self.report(),b'lock',1)
    def test_audit_error(self):
        a=self.report(); a['error']={'detail':'not retained'}
        with self.assertRaises(ValueError): audit.evaluate(a,b'lock',1)

class CandidateTests(unittest.TestCase):
    def test_patch_exact(self):
        import apply_headers
        value=apply_headers.patch_api("app.disable('x-powered-by')\n")
        self.assertIn("res.set('X-Content-Type-Options', 'nosniff')",value)
    def test_patch_wrong_anchor(self):
        import apply_headers
        with self.assertRaises(ValueError): apply_headers.patch_api('unexpected')
    def test_patch_repeat(self):
        import apply_headers
        with self.assertRaises(ValueError): apply_headers.patch_api(apply_headers.patch_api("app.disable('x-powered-by')\n"))
    def test_advisory_empty(self):
        import advisories, json
        r={'auditReportVersion':2,'metadata':{'vulnerabilities':dict.fromkeys(['info','low','moderate','high','critical','total'],0)},'vulnerabilities':{}}
        self.assertEqual(advisories.collect(r,json.dumps({'packages':{}}).encode(),0)['findings'],[])

class RegressionTests(unittest.TestCase):
    def fixture(self): return {'success':True,'numPassedTests':1,'numFailedTests':0,'numPendingTests':0,'numTodoTests':0,'testResults':[{'name':'/tmp/example.test.ts','assertionResults':[{'status':'passed'}]}]}
    def test_unit_pass(self):
        import regression
        self.assertEqual(regression.evaluate(self.fixture(),'web',0)['passed'],1)
    def test_unit_skip_block(self):
        import regression
        x=self.fixture(); x['testResults'][0]['assertionResults'].append({'status':'pending'}); x['numPendingTests']=1
        with self.assertRaises(ValueError): regression.evaluate(x,'web',0)
    def test_integration_skip(self):
        import regression
        x=self.fixture(); x['testResults'].append({'name':'/tmp/src/integration/characters.local.test.ts','assertionResults':[{'status':'pending'}]}); x['numPendingTests']=1
        self.assertEqual(regression.evaluate(x,'api',0)['skipped'],1)
    def test_unit_failed(self):
        import regression
        with self.assertRaises(ValueError): regression.evaluate(self.fixture(),'web',1)

if __name__=='__main__': unittest.main(verbosity=2)
