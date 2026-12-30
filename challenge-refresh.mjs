import {collectChallenges} from './worker.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const output='docs/challenges.js',prefix='const challengeSnapshot=';
const data=JSON.parse(readFileSync(output,'utf8').trim().slice(prefix.length,-1));
for(const format of ['Modern','Legacy','Pauper','Standard','Pioneer','Premodern']){
 try{
  data[format]=await collectChallenges(format,path=>process.env.CHALLENGE_FIXTURES?
   readFileSync(process.env.CHALLENGE_FIXTURES+(path.includes('tournaments/')?'/gft':'/events/')+path.split('/').pop(),'utf8'):
   execFileSync('curl',['-fsSL','--max-time','20','https://www.mtggoldfish.com'+path],{encoding:'utf8',maxBuffer:8000000}));
  console.log(format,data[format].length);
 }catch{console.warn('No new Challenge results:',format)}
}
writeFileSync(output,prefix+JSON.stringify(data)+';\n');
