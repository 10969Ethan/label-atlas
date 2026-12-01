import * as T from '../vendor/three-bundle.min.js';

// Sample the actual dress surface so details follow each size and body.
export function dressDetails(mesh, type, body, color) {
  const group = new T.Group(), box = new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
  const ray = new T.Raycaster(), probe = new T.Mesh(mesh.geometry, new T.MeshBasicMaterial({side:T.DoubleSide}));
  const scale = body.height / 172, dark = new T.Color(color).multiplyScalar(.65);
  const seam = new T.MeshStandardMaterial({color:dark,side:T.DoubleSide});
  const cloth = new T.MeshStandardMaterial({color:new T.Color(color).multiplyScalar(.91),side:T.DoubleSide});
  const button = new T.MeshStandardMaterial({color:new T.Color(color).getHSL({}).l>.45?0x665d55:0xb5ada2});
  const h=body.height*.00838, hem=box.min.y, chest=body.chest*.0025;
  const pt=(x,y,back=false)=>{
    ray.set(new T.Vector3(x,y,back?-1:1),new T.Vector3(0,0,back?1:-1));
    const hit=ray.intersectObject(probe,false)[0];
    return hit?.point.add(new T.Vector3(0,0,back?-.002:.002));
  };
  function line(points,r=.002) {
    const valid=points.filter(Boolean); if(valid.length<2)return;
    group.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(valid),Math.max(12,valid.length*2),r*scale,5,false),seam));
  }
  function stitch(x1,y1,x2,y2,r) {
    line(Array.from({length:12},(_,i)=>pt(x1+(x2-x1)*i/11,y1+(y2-y1)*i/11)),r);
  }
  const neck=body.neck*.00165;
  function band(y,half,depth=.016) {
    for(const back of [false,true]) for(const dy of [0,depth])
      line(Array.from({length:23},(_,i)=>pt(half*(i/11-1),y+dy,back)),.0022);
  }
  if(['shirt','jacket'].includes(type)) {
    const bandGeo=new T.CylinderGeometry(neck*.97,neck*1.1,.024*scale,32,1,true);
    const stand=new T.Mesh(bandGeo,cloth);stand.scale.z=.82;stand.position.y=h;group.add(stand);
    for(const sign of [-1,1]){
      const collar = [
        new T.Vector3(sign*.012,h-.023,neck*.84),
        new T.Vector3(sign*neck,h+.009,0),
        pt(sign*neck*1.16,h-.084*scale)
      ];
      if(collar[2]){
        const geo=new T.BufferGeometry().setFromPoints(collar);geo.setIndex([0,1,2]);geo.computeVertexNormals();
        group.add(new T.Mesh(geo,cloth));line([...collar,collar[0]],.002);
      }
      stitch(sign*neck*1.2,h-.014,sign*chest*.86,h-.04);
    }
    stitch(-.008,hem+.022,-.008,h-.04);stitch(.008,hem+.022,.008,h-.04);
    for(let i=0;i<6;i++){
      const at=pt(0,hem+.065+(h-hem-.14)*i/5);if(!at)continue;
      const m=new T.Mesh(new T.SphereGeometry(.0065*scale,10,7),button);m.scale.z=.38;m.position.copy(at);group.add(m);
    }
    if(type==='jacket')for(const side of [-1,1])stitch(side*.07,hem+.12,side*.14,hem+.16,.006);
  }
  if(type==='tee'||type==='shirt'||type==='jacket'){
    const points=Array.from({length:23},(_,i)=>{const x=i/11-1;return pt(x*neck,h-(.018+.035*(1-x*x))*scale)});
    line(points,type==='tee'?.006:.003);
  }
  if(type==='hoodie'){
    const hood=new T.Mesh(new T.SphereGeometry(1,24,16,0,Math.PI*2,0,Math.PI*.77),cloth);
    hood.scale.set(.115*scale,.135*scale,.074*scale);hood.position.set(0,h-.019,-.082*scale);hood.rotation.x=-.44;group.add(hood);
    for(const k of [-1,1]){
      stitch(k*.055,hem+.18,k*.115,hem+.08,.004);stitch(0,hem+.18,k*.055,hem+.18);
      stitch(0,hem+.045,k*.115,hem+.045);
    }
    band(hem+.018,chest*.72);
  }
  if(['shirt','hoodie','jacket'].includes(type)) {
    const pa=mesh.geometry.attributes.position;
    for(const side of [-1,1]){
      let end=Infinity;
      for(let i=0;i<pa.count;i++)if(side*pa.getX(i)>chest*.99)end=Math.min(end,pa.getY(i));
      if(!Number.isFinite(end))continue;
      for(const dy of [.015,.045])line(Array.from({length:22},(_,i)=>pt(side*(chest*.98+i*.007),end+dy)),.0025);
    }
  }
  if(['pants','shorts'].includes(type)){
    const waist=box.max.y;band(waist-.032,body.waist*.00165);
    stitch(.007,waist-.03,.015,waist-.13);
    for(const sign of [-1,1]){
      stitch(sign*.09,waist-.025,sign*.145,waist-.115);
      stitch(sign*.068,waist-.038,sign*.068,waist-.006,.005);
    }
  }
  probe.material.dispose();group.userData.materials=[seam,cloth,button];return group;
}
export function clearDetails(group) {
  if(!group)return;group.removeFromParent();group.traverse(m=>m.geometry?.dispose());group.userData.materials.forEach(m=>m.dispose());
}
