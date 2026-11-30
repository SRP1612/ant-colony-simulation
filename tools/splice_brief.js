// Replace the in-game brief with handoff/brief_v3.txt. Usage: node splice_brief.js <antsim folder>
const fs=require('fs'),path=require('path'),d=process.argv[2];
const f=path.join(d,'index.html');let t=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const open='<script type="text/plain" id="brief">\n',a=t.indexOf(open),b=t.indexOf('</script>',a);
if(a<0||b<0)throw new Error('brief not found');
const brief=fs.readFileSync(path.join(d,'handoff','brief_v3.txt'),'utf8').replace(/\r\n/g,'\n');
if(brief.includes('</script'))throw new Error('brief must not contain a closing script tag');
t=t.slice(0,a+open.length)+brief+'\n'+t.slice(b);fs.writeFileSync(f,t);console.log('brief replaced,',brief.length,'chars');
