import json
from pathlib import Path
p=Path('protocol/openapi.json'); d=json.loads(p.read_text(encoding='utf-8'))
assert d['openapi']=='3.1.0' and d['security']==[{'deviceToken': []}]
ids=[]
for path, methods in d['paths'].items():
 for method, op in methods.items():
  if method not in ('get','post','put','patch','delete'): continue
  ids.append(op['operationId'])
  assert op.get('security',d['security']) != [], (path,method)
  if method in ('post','put','patch','delete'):
   assert {'$ref':'#/components/parameters/CommandId'} in op.get('parameters',[]), (path,method)
assert len(ids)==len(set(ids))
print(f'Contract security and command-ID invariants passed ({len(ids)} operations)')
