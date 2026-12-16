// Keep this default function self-contained. The Rust Web exporter embeds it as a classic script.
export default function drawTerrain(ctx, tile, sx, sy, w, h, iso, x, y, elevation) {
  if (sx < -w || sx > ctx.canvas.width + w || sy < -h || sy > ctx.canvas.height + w * 2) return;
  const name = tile.name.toLowerCase();
  const tree = /tùng|bách|cây|thông|tre\b/.test(name);
  const road = /đường|lối/.test(name);
  const water = tile.kind === "water";
  const bridge = tile.kind === "bridge";
  const wall = tile.kind === "wall";
  const stone = !tree && !road && tile.kind === "prop";
  let seed = (Math.imul(x + 83, 73856093) ^ Math.imul(y + 17, 19349663)) >>> 0;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function polygon(color, ...points) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.save();
  ctx.translate(sx, sy);
  if (tree || stone) {
    ctx.scale(w, w);
    ctx.fillStyle = "#0b201e66";
    ctx.beginPath();
    ctx.ellipse(.08, 0, .32, .105, -.08, 0, Math.PI * 2);
    ctx.fill();
    if (tree) {
      const scale = .76 + rand() * .32;
      ctx.scale(scale, scale);
      ctx.fillStyle = "#63422a";
      ctx.fillRect(-.042, -.45, .084, .47);
      ctx.fillStyle = "#b58654";
      ctx.fillRect(-.04, -.4, .022, .4);
      for (let i = 0; i < 4; i++) {
        const r = .42 - .065 * i, b = -.19 - .19 * i;
        polygon("#123932", -r,b, 0,b-.51, r,b, .08,b+.07);
        polygon(["#215645","#27694f","#337e59","#499666"][i], -r,b-.04, 0,b-.51, r*.8,b-.09, 0,b+.01);
        polygon("#91ba704f", -r,b-.04, 0,b-.51, -.07,b-.14);
      }
    } else {
      polygon(tile.color, -.27,0, -.18,-.28, .04,-.55, .24,-.23, .2,0, 0,.07);
      polygon("#ffffff66", -.18,-.28, .04,-.55, -.03,-.21, -.27,0);
      polygon("#00192266", -.03,-.21, .24,-.23, .2,0, 0,.07);
    }
    ctx.restore();
    return;
  }
  const z = iso ? elevation : 0;
  if (z > 0) {
    polygon(tile.color, -w/2,-z, w/2,-z, w/2,0, 0,h/2, -w/2,0);
    polygon("#071e2a66", 0,h/2-z, w/2,-z, w/2,0, 0,h/2);
    ctx.translate(0, -z);
  }
  if (iso) ctx.transform(w/2,h/2,-w/2,h/2,0,0);
  else ctx.scale(w,h);
  ctx.translate(-.5,-.5);
  ctx.fillStyle = tile.color;
  ctx.fillRect(-.008,-.008,1.016,1.016);
  ctx.beginPath();
  ctx.rect(0,0,1,1);
  ctx.clip();
  if (bridge || road || wall) {
    const rows = bridge ? 6 : 3;
    for (let row = 0; row < rows; row++) {
      const step = bridge ? 1 : .5;
      for (let u = bridge ? 0 : -(row % 2)*.25; u < 1; u += step) {
        ctx.fillStyle = "#13212466";
        ctx.fillRect(u,row/rows,step,1/rows);
        ctx.fillStyle = tile.color;
        ctx.fillRect(u+.012,row/rows+.01,step-.024,1/rows-.03);
        ctx.fillStyle = rand() > .5 ? "#fff2cc28" : "#28190716";
        ctx.fillRect(u+.012,row/rows+.01,step-.024,1/rows-.03);
        ctx.fillStyle = "#fff6d548";
        ctx.fillRect(u+.03,row/rows+.015,step-.06,.022);
      }
    }
    if (bridge) {
      for (const edge of [.04,.89]) {
        ctx.fillStyle="#462f24";
        ctx.fillRect(edge,0,.075,1);
        ctx.fillStyle="#e4b477";
        ctx.fillRect(edge,0,.025,1);
        for (const v of [.06,.85]) {
          ctx.fillStyle="#342525";
          ctx.fillRect(edge-.017,v,.11,.105);
          ctx.fillStyle="#ffd892";
          ctx.fillRect(edge+.012,v+.018,.05,.05);
        }
      }
    }
  } else if (water) {
    const g = ctx.createLinearGradient(0,0,1,1);
    g.addColorStop(0,"#093b6033");
    g.addColorStop(.5,"#4cdbcf44");
    g.addColorStop(1,"#093b6033");
    ctx.fillStyle = g;
    ctx.fillRect(0,0,1,1);
    for (let i=0;i<9;i++) {
      const u=rand(), v=rand(), len=.09+rand()*.22;
      ctx.strokeStyle = i%2 ? "#d5ffff70" : "#083a5c44";
      ctx.lineWidth=.024;
      ctx.beginPath();
      ctx.moveTo(u,v);
      ctx.quadraticCurveTo(u+len*.4,v-.03,u+len,iso?v-len:v);
      ctx.stroke();
    }
  } else {
    for (let i=0;i<13;i++) {
      const u=rand(), v=rand();
      ctx.fillStyle = i%2 ? "#aec97b46" : "#102d2140";
      ctx.fillRect(u,v,.035+rand()*.09,.038);
      if (i%4===0) polygon("#c2d98366",u,v,u-.085,v-.12,u+.025,v-.04,u+.052,v-.12,u+.052,v);
    }
    if (rand() < .22) {
      for (let j=0;j<3;j++) {
        const u=.17+rand()*.66, v=.18+rand()*.64;
        ctx.fillStyle=j===0 ? "#ffbdb7" : "#fff4d9";
        ctx.fillRect(u-.065,v-.022,.13,.044);
        ctx.fillRect(u-.022,v-.065,.044,.13);
        ctx.fillStyle="#e6a23a";
        ctx.fillRect(u-.02,v-.02,.04,.04);
      }
      ctx.fillStyle="#ffe2a6";
      ctx.fillRect(.34,.42,.06,.06);
      ctx.fillRect(.47,.38,.045,.045);
    }
  }
  ctx.restore();
}
