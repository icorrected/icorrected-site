"""النسخة الفرنسية من فضاء التلميذ: تُولَّد من الملفات العربية (المصدر الوحيد) ومن جدول الترجمة tools/student_fr.json.
python tools/student_fr.py        يكتب public/student/fr/*.js ويتوقف إن وُجد نص عربي بلا ترجمة
python tools/student_fr.py list F يطبع نصوص الملف مرقّمة"""
import re,json,sys,pathlib
H=pathlib.Path(__file__).parent; P=H.parent/'public/student'; A='\u0600-\u06ff'; FILES=['cours-data.js','powers.js','cours.js','app.js']
RX=re.compile(f"[«(]?[{A}][^<>`'\"${{}}\\\\\\n]*")
def src(f):
    t=(P/f).read_text(encoding='utf-8'); t=re.sub(r'/\*.*?\*/',lambda m:'' if re.search(f'[{A}]',m[0]) else m[0],t,flags=re.S)
    return re.sub(rf'(?m)(^|\s)//[^\n]*[{A}][^\n]*$','',t)
def frags(t): return [(m.start(),m[0].rstrip()) for m in RX.finditer(t)]
def main():
    D=json.loads((H/'student_fr.json').read_text(encoding='utf-8')); (P/'fr').mkdir(exist_ok=True); bad=0
    for f in FILES:
        t=src(f)
        for a,b in D['code'].get(f,[]):
            if t.count(a)!=1: print(f,'code',t.count(a),a[:90]); bad+=1
            t=t.replace(a,b)
        for a,b in D['all'].get(f,[]):
            if a not in t: print(f,'all',a); bad+=1
            t=t.replace(a,b)
        T=[tuple(x) for x in D['text'].get(f,[])]; o=[];i=0;last=0
        for s,x in frags(t):
            j=next((k for k in range(i,len(T)) if T[k][0]==x),None)      # بالترتيب، وإلا أول ترجمة للنص نفسه
            if j is None: j=next((k for k in range(len(T)) if T[k][0]==x),None)
            else: i=j+1
            if j is None: print(f,'بلا ترجمة:',x); bad+=1; continue
            o+=[t[last:s],T[j][1]]; last=s+len(x)
        r=''.join(o)+t[last:]
        if re.search(f'[{A}]',r): bad+=1; print(f,'بقي نص عربي:',re.findall(f'.{{0,40}}[{A}].{{0,40}}',r)[:3])
        (P/'fr'/f).write_text('/* fichier généré par tools/student_fr.py : ne pas modifier ici */\n'+r,encoding='utf-8',newline='\n')
    print('fautes',bad); sys.exit(bool(bad))
if __name__=='__main__':
    if sys.argv[1:2]==['list']:
        for i,(s,x) in enumerate(frags(src(sys.argv[2]))): print(i,x)
    else: main()
