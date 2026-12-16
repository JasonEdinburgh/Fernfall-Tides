// Serve just the finished game. No browsing, uploads or other files.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {randomBytes} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
const page=readFileSync(new URL('Fernfall-Alices-Wilds.html',import.meta.url));
const lan=process.argv.includes('--lan');
let address='127.0.0.1';
if(lan){
  const cards=Object.entries(networkInterfaces()).flatMap(([name,list])=>list
    .filter(x=>x.family==='IPv4'&&!x.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(x.address))
    .map(x=>({name,address:x.address})));
  if(!cards.length)throw Error('Connect to your home Wi-Fi first.');
  console.log('Use a trusted private network. Anyone on that network with the link can open this game while the server is running.');
  console.table(cards.map((c,i)=>({number:i+1,...c})));
  const prompt=createInterface({input:process.stdin,output:process.stdout});
  const number=Number(await prompt.question('Choose your home network number or press Enter to cancel. '));
  prompt.close();
  if(!cards[number-1])process.exit(0);
  address=cards[number-1].address;
}
const path='/'+randomBytes(6).toString('base64url');
const server=createServer((req,res)=>{
  if(req.url!==path||!['GET','HEAD'].includes(req.method)){
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':page.length,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  res.end(req.method==='HEAD'?undefined:page);
});
server.listen(0,address,()=>{
  console.log('Open http://'+address+':'+server.address().port+path);
  console.log('Press Ctrl+C or close this window to stop sharing.');
});
