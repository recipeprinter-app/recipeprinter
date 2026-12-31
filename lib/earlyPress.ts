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
 * It is made once, and only while it is still what the person wants
 * (e2e/early-press.spec.ts tries every way it could go wrong):
 *
 * - Pressing, typing or Escape since then takes its place, and so does leaving
 *   the page, or `GIVE_UP_MS` going by. So it is remembered at once, and only
 *   then checked for React having answered it already.
 * - The button has to be the one that was pressed: still there to see, not
 *   covered, not switched off, and saying what it said.
 * - Another press on the same button within `SAME_PRESS_MS` of making it is an
 *   impatient tap at the page that was still loading, not a second request.
 */
const GIVE_UP_MS = 15_000;
/** React attaches handlers a moment before a component's effects have run, and
    some handlers need what those set up. */
const SETTLE_MS = 150;
const SAME_PRESS_MS = 500;

/** Runs in `<head>`, so it is plain ES5 in a string, like the other head scripts. */
export function earlyPressInlineScript(): string {
  return `(function(){try{
var pending=null,made=null;
function ready(el){for(var k in el)if(k.indexOf("__reactProps$")===0)return true;return false}
function drop(){if(!pending)return;clearInterval(pending.timer);if(pending.pulse)pending.pulse.cancel();pending=null}
function face(el){return [location.pathname+location.search,el.textContent,el.getAttribute("aria-label"),el.getAttribute("aria-expanded"),el.getAttribute("aria-pressed"),el.disabled||el.getAttribute("aria-disabled")==="true"].join("|")}
function there(el){
  var box=el.getBoundingClientRect(),top=el.isConnected&&document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
  return !!top&&el.contains(top)&&document.visibilityState==="visible";
}
function hold(el,again){
  drop();
  var mine=pending={el:el,at:Date.now(),face:face(el),timer:0,pulse:null};
  setTimeout(function(){
  if(pending!==mine)return;
  if(ready(el)){drop();return}
  try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches)mine.pulse=el.animate([{opacity:1},{opacity:.6},{opacity:1}],{duration:1200,iterations:Infinity})}catch(e){}
  mine.timer=setInterval(function(){
    if(!el.isConnected||Date.now()-mine.at>${GIVE_UP_MS}){if(pending===mine)drop();return}
    if(!ready(el))return;
    clearInterval(mine.timer);
    setTimeout(function(){
      if(pending!==mine)return;
      drop();
      if(face(el)!==mine.face||!there(el))return;
      made={el:el,at:Date.now()};
      again();
      window.dispatchEvent(new CustomEvent("rp:early-press",{detail:{waitedMs:Date.now()-mine.at}}));
    },${SETTLE_MS});
  },50);
  },0);
}
addEventListener("click",function(event){
  if(!event.isTrusted||!event.target||!event.target.closest)return;
  var el=event.target.closest("button,[role=tab],[role=button]");
  if(el&&made&&Date.now()-made.at<${SAME_PRESS_MS}&&(made.el===el||made.el.contains(el))){event.preventDefault();event.stopPropagation();return}
  if(!el||ready(el)){drop();return}
  if(el.disabled)return;
  hold(el,function(){el.click()});
},true);
addEventListener("submit",function(event){
  var form=event.target;
  if(!form||ready(form))return;
  event.preventDefault();
  hold(form,function(){form.requestSubmit()});
},true);
addEventListener("input",drop,true);
addEventListener("pagehide",drop);
addEventListener("keydown",function(event){if(event.key==="Escape")drop()},true);
}catch(e){}})();`;
}
