import re,json
s=open('sql/schema.sql').read()
tables={}
def split(s):
 out=[]; n=0; a=0
 for i,c in enumerate(s):
  if c=='(': n+=1
  elif c==')': n-=1
  elif c==',' and n==0: out.append(s[a:i].strip());a=i+1
 return out+[s[a:].strip()]
for t,b in re.findall(r'CREATE TABLE (\w+) \((.*?)\);',s,re.S):
 cols={}; uniques=[]
 for c in split(b):
  if c.startswith('UNIQUE('): uniques.append(c[7:-1].split(','));continue
  if c.startswith('CHECK'):continue
  m=re.match(r'(\w+) (serial|int|text|double precision|date|timestamptz|boolean|numeric\(14,2\))(.*)',c)
  if not m:raise Exception(c)
  name,typ,opts=m.groups()
  ref=re.search(r'REFERENCES (\w+)',opts); default=re.search(r"DEFAULT ('[^']*'|now\(\)|\w+)",opts)
  enum=re.search(r"IN \(([^)]*)\)",opts)
  cols[name]=dict(type=typ,required='NOT NULL' in opts or 'PRIMARY KEY' in opts,ref=ref.group(1) if ref else None,default=default.group(1) if default else None,unique=' UNIQUE' in opts,choices=re.findall(r"'([^']*)'",enum.group(1)) if enum else [])
 tables[t]={'fields':cols,'uniques':uniques}
open('lib/schema.json','w').write(json.dumps(tables,indent=2))
header='generator client {\n  provider = "prisma-client-js"\n}\ndatasource db {\n  provider = "postgresql"\n  url = env("DATABASE_URL")\n}\n'
models={t:[] for t in tables}
for t, obj in tables.items():
 for n,c in obj['fields'].items():
  typ={'serial':'Int','int':'Int','text':'String','double precision':'Float','date':'DateTime','timestamptz':'DateTime','boolean':'Boolean','numeric(14,2)':'Decimal'}[c['type']]
  native={'date':' @db.Date','timestamptz':' @db.Timestamptz(6)','numeric(14,2)':' @db.Decimal(14,2)'}.get(c['type'],'')
  d=c['default']; attr=' @id @default(autoincrement())' if n=='id' else (' @unique' if c['unique'] else '')
  if d: attr+=' @default('+ (json.dumps(d[1:-1]) if d.startswith("'") else d)+')'
  models[t].append(f"  {n} {typ}{'' if c['required'] else '?'}{attr}{native}")
  if c['ref']:
   name=t+'_'+n
   models[t].append(f"  rel_{n} {c['ref']}{'' if c['required'] else '?'} @relation(\"{name}\", fields: [{n}], references: [id])")
   models[c['ref']].append(f"  back_{name} {t}{'?' if c['unique'] else '[]'} @relation(\"{name}\")")
 for u in obj['uniques']: models[t].append('  @@unique(['+','.join(u)+'])')
open('prisma/schema.prisma','w').write(header+'\n'.join('model '+t+' {\n'+'\n'.join(rows)+'\n}' for t,rows in models.items()))
