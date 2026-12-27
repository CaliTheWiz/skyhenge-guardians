import {openBrowser,serve,build,openGame,run} from './tests/lib.mjs';
build();const b=await openBrowser(),s=await serve();
for(const [n,w,h,phone,i] of [['upright',393,852,true,{left:0,right:0,top:59,bottom:34}],['sideways',852,393,true,{left:59,right:59,top:0,bottom:21}],['desktop',1280,720,false,{left:0,right:0,top:0,bottom:0}]]){
 const {page,context}=await openGame(b,s.url,{w,h,phone,insets:i,scale:2});
 await run(page,2);await page.screenshot({path:`/tmp/${n}.png`});
 console.log(n,await page.evaluate(()=>[...document.querySelectorAll('#mark b,#mark i')].map(e=>{const r=document.createRange();r.selectNodeContents(e);const q=r.getBoundingClientRect();return [q.left,q.right,devicePixelRatio]})));
 await page.locator('#mark').screenshot({path:`/tmp/${n}-mark.png`});
 await context.close();}
await b.close();s.stop();process.exit()
