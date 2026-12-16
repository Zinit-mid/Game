// Also embedded by the standalone exporter. Coordinates are relative to the feet.
export default function drawFigure(ctx, x, y, size, name, color, trim, angle, time, boss) {
  const ink = "#142538", gold = "#ffdb89", skin = "#f8c79c";
  const side = Math.cos(angle), depth = Math.sin(angle);
  const bob = Math.sin(time * 3) * 1.2;
  const beast = /sói|hổ|báo|chó|lang thú|wolf|fox|cáo/i.test(name);
  const elder = /lão|sư phụ|chân nhân/i.test(name);
  const hair = elder ? "#dde7df" : "#1d2d42";
  function shape(fill, ...pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0],pts[1]);
    for (let i=2;i<pts.length;i+=2) ctx.lineTo(pts[i],pts[i+1]);
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
  }
  function oval(fill,u,v,a,b,turn=0) {
    ctx.beginPath();
    ctx.ellipse(u,v,a,b,turn,0,Math.PI*2);
    ctx.fillStyle=fill;
    ctx.fill();
  }
  ctx.save();
  ctx.translate(x,y);
  ctx.scale((side < 0 ? -1 : 1)*size/100,size/100);
  oval("#06182466",0,0,36,7);
  if (beast) {
    const f=Math.abs(side);
    const length=16+17*f;
    const tail=-length;
    shape(ink,tail+10,-19,tail-14,-19,tail-27,-39+bob,tail,-30,tail+11,-34);
    shape(trim,tail-19,-29,tail-27,-39+bob,tail-12,-34);
    for(const k of [-1,1]) {
      const u=k*(8+14*f);
      shape(ink,u-8,-24,u+6,-23,u+3,-4,u+9,0,u-5,0);
      oval(trim,u+1,-3,5,2);
    }
    oval(color,0,-27+bob,length,16);
    ctx.translate(23*f,-42+bob);
    shape(ink,-20,-22,-6,-14,8,-15,19,-23,17,-5,23,6,12,4,7,18,-2,24,-17,10,-23,12,-18,0);
    shape(color,-16,-16,-6,-9,8,-10,15,-16,13,-4,18,3,4,15,-13,6);
    if(depth>-.75) {
      shape(trim,-12,0,2,5,14,0,8,13,2,17);
      oval(ink,3,9,4,3);
      for(const k of [-1,1]) oval(gold,2+k*8,-2,3,1.6,-k*.35);
    }
  } else {
    for(const k of [-1,1]) oval(ink,k*10,-4,8,4);
    ctx.translate(0,bob);
    const lean=Math.abs(side)*6;
    shape(hair,-8,-84,-16,-63,-28,-43,-21,-46,-31,-22,-9,-36,8,-68);
    shape(trim,-9,-75,-34,-62,-46,-66,-34,-58,-8,-68);
    shape(ink,-15,-57,13,-57,20,-28,28,-9,4,-4,-27,-10,-15,-31);
    shape(color,-14,-58,13,-58,10,-36,24,-12,4,-7,-23,-12,-10,-36);
    shape("#071c3566",-9,-34,2,-36,-4,-9,-22,-13);
    shape(trim,0,-34,5,-34,16,-11,10,-10);
    for(const k of [-1,1]) {
      ctx.save();
      ctx.scale(k,1);
      shape(color,9,-58,18,-54,30,-32,14,-25,10,-39);
      shape("#10254066",12,-47,25,-33,14,-26);
      shape(trim,13,-31,28,-38,30,-33,14,-26);
      oval(skin,23,-29,4,4);
      ctx.restore();
    }
    shape(trim,-13,-56,-6,-60,4,-44,12,-57,15,-53,1,-37);
    shape(ink,-13,-39,13,-39,13,-33,-13,-33);
    oval(gold,2,-36,4,3);
    ctx.translate(lean,-70);
    oval(ink,0,0,20,20);
    oval(hair,0,-2,19,19);
    oval(hair,-4,-20,8,8);
    shape(gold,-14,-17,8,-19,9,-16,-14,-14);
    if (boss) shape(gold,-16,-26,-6,-21,0,-31,6,-21,16,-26,11,-15,-11,-15);
    if(depth>-.75) {
      ctx.translate(lean*.75,0);
      oval(skin,0,3,15,15);
      shape(hair,-17,6,-18,-9,-3,-18,14,-11,16,0,6,-8,-3,-2,-1,-7);
      for(const k of [-1,1]) {
        oval(ink,k*7,4,1.8,3);
        oval(hair,k*7,0,4,1,k*-.24);
      }
      if(elder) shape(hair,-12,9,0,12,12,9,6,24,-2,31,-9,21);
      else oval("#ac5f50",1,11,2.5,.8);
    } else {
      shape(hair,-12,-5,11,-5,13,24,-5,36,-13,15);
      oval(trim,0,1,10,2);
    }
  }
  ctx.restore();
}
