/**
 * Presses made before React has taken over the page.
 *
 * The HTML arrives with every button drawn, and each stays deaf until the
 * page's JavaScript has downloaded and run: seconds, on a slow phone. A press
 * in that gap was simply lost (2026-12-30, e2e/press-lands.spec.ts).
 *
 * So this runs from `<head>`, notes the latest press on a button React hasn't
 * reached, shows it was felt with a slow pulse, and presses it again once React
 * has it. A form sent early is held the same way, instead of the browser
 * reloading the page with what was typed in the address. Links are left alone:
 * the browser follows those without us.
 *
 * A press is dropped when its button has gone, after `GIVE_UP_MS` (whoever
 * pressed has moved on), or when a later press takes its place.
 */
const GIVE_UP_MS = 15_000;
/** React attaches handlers a moment before a component's effects have run, and
    some handlers need what those set up. */
const SETTLE_MS = 150;

/** Runs in `<head>`, so it is plain ES5 in a string, like the other head scripts. */
export function earlyPressInlineScript(): string {
  return `(function(){try{
var pending=null;
function ready(el){for(var k in el)if(k.indexOf("__reactProps$")===0)return true;return false}
function drop(){if(!pending)return;clearInterval(pending.timer);if(pending.pulse)pending.pulse.cancel();pending=null}
function hold(el,again){
  drop();
  var mine=pending={el:el,at:Date.now(),timer:0,pulse:null};
  try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches)mine.pulse=el.animate([{opacity:1},{opacity:.6},{opacity:1}],{duration:1200,iterations:Infinity})}catch(e){}
  mine.timer=setInterval(function(){
    if(!el.isConnected||Date.now()-mine.at>${GIVE_UP_MS}){if(pending===mine)drop();return}
    if(!ready(el))return;
    clearInterval(mine.timer);
    setTimeout(function(){
      if(pending!==mine)return;
      drop();
      if(!el.isConnected)return;
      again();
      window.dispatchEvent(new CustomEvent("rp:early-press",{detail:{waitedMs:Date.now()-mine.at}}));
    },${SETTLE_MS});
  },50);
}
addEventListener("click",function(event){
  if(!event.isTrusted||!event.target||!event.target.closest)return;
  var el=event.target.closest("button,[role=tab],[role=button]");
  if(!el||ready(el)){drop();return}
  if(el.disabled)return;
  setTimeout(function(){if(!ready(el))hold(el,function(){el.click()})},0);
},true);
addEventListener("submit",function(event){
  var form=event.target;
  if(!form||ready(form))return;
  event.preventDefault();
  setTimeout(function(){hold(form,function(){form.requestSubmit()})},0);
},true);
}catch(e){}})();`;
}
