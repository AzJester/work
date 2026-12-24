import * as THREE from 'three';

// An analytic desert horizon with two cloud decks. The high, thin cloud texture
// is continuous in world direction and never rotates with the user's camera.
export function desertSky(scene) {
  const size=256, bytes=new Uint8Array(size*size);
  let state=137;
  for (let i=0;i<bytes.length;i++) {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    bytes[i]=state>>>24;
  }
  const noise=new THREE.DataTexture(bytes,size,size,THREE.RedFormat);
  noise.magFilter=THREE.LinearFilter;
  noise.minFilter=THREE.LinearMipMapLinearFilter;
  noise.generateMipmaps=true;
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  noise.needsUpdate=true;
  const u={
    sunRay:{value:new THREE.Vector3()}, horizon:{value:new THREE.Color()},
    noiseMap:{value:noise}, haze:{value:0}, storm:{value:0}, drift:{value:0},
    cloudCover:{value:0}
  };
  const sky=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.ShaderMaterial({
    uniforms:u,side:THREE.BackSide,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      uniform vec3 sunRay,horizon;
      uniform float haze,storm,drift,cloudCover;
      uniform sampler2D noiseMap;
      varying vec3 ray;
      float cloud(vec2 p){
        float f=0.;
        mat2 turn=mat2(1.78,1.01,-1.01,1.78);
        float amp=.50;
        for(int i=0;i<6;i++){
          f+=texture2D(noiseMap,p*.00390625).r*amp;
          p=turn*p+vec2(3.22,11.5);
          amp*=.52;
        }
        return f;
      }
      void main(){
        vec3 d=normalize(ray);
        float height=max(0.,d.y),sunHeight=sunRay.y;
        float light=smoothstep(-.17,.11,sunHeight);
        float twilight=1.-smoothstep(.015,.32,abs(sunHeight));
        float facing=max(0.,dot(d,sunRay)),arc=length(d-sunRay);
        float solar=smoothstep(-.10,.025,sunHeight);
        vec3 zenith=mix(vec3(.018,.035,.09),vec3(.115,.34,.607),light);
        vec3 upper=mix(vec3(.04,.08,.15),vec3(.27,.58,.83),light);
        upper=mix(upper,vec3(.41,.39,.59),twilight*.60);
        vec3 blue=mix(zenith,upper,exp(-height*2.7));
        vec3 c=mix(horizon,blue,1.-exp(-height*6.2));
        float scatter=exp(-height*6.)*(.06+.94*pow(facing,4.));
        c=mix(c,vec3(1.,.53,.24),scatter*twilight*.84);
        c+=solar*vec3(.30,.18,.085)*pow(facing,5.);
        c+=solar*vec3(.94,.58,.19)*.023/(arc+.029);
        c=mix(c,vec3(.73,.54,.37)*(.16+.84*light),haze*.76);
        vec2 skyPt=d.xz/(height+.038);
        vec2 p=skyPt*vec2(1.45,2.1)+vec2(drift,12.);
        float f=cloud(p+cloud(skyPt*2.)*1.3);
        float thin=cloud(skyPt*vec2(1.17,8.)+vec2(drift*.5,4.2));
        float amount=smoothstep(.61,.84,thin)*.22 + smoothstep(.62-.265*cloudCover,.79-.25*cloudCover,f)*.97;
        amount*=smoothstep(.0,.15,cloudCover);
        vec3 cloudLit=mix(vec3(.78,.84,.90),vec3(1.,.955,.91),(1.-smoothstep(.55,.81,f)));
        cloudLit=mix(cloudLit,vec3(1.,.63,.42),twilight*.8);
        cloudLit*=.1+.9*light;
        cloudLit+=twilight*vec3(.33,.17,.12)*facing;
        c=mix(c,cloudLit,clamp(amount+storm*.47,0.,1.)*smoothstep(.008,.09,height));
        c=mix(c,vec3(.49,.52,.57)*(.17+light*.83),storm*.68);
        c+=vec3(1.,.86,.59)*solar*(1.-smoothstep(.0042,.0055,arc))*(1.-storm);
        gl_FragColor=vec4(c,1.);
      }`
  }));
  sky.frustumCulled=false;
  sky.renderOrder=1000;
  scene.add(sky);
  // Linear radiance for the environment capture. Keep the solar disc out
  // of the diffuse term; the directional light supplies that energy once.
  const envScene=new THREE.Scene();
  const skyEnv=new THREE.Mesh(new THREE.BoxGeometry(600,600,600),new THREE.ShaderMaterial({
    side:THREE.BackSide, uniforms:u,
    vertexShader:`varying vec3 v;
      void main(){ v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 v;uniform vec3 sunRay; uniform float storm;
      void main(){
        vec3 d=normalize(v);
        float day=smoothstep(-.12,.19,sunRay.y);
        float warm=pow(max(dot(sunRay,d),0.),12.);
        vec3 top=mix(vec3(.62,.69,.83),vec3(.06,.19,.48),sqrt(max(0.,d.y)));
        top+=vec3(.78,.43,.21)*warm*(1.-storm);
        vec3 g=mix(vec3(.128,.11,.096),top,smoothstep(-.09,.025,d.y));
        gl_FragColor=vec4(g*(.047+.62*day),1.);
      }`
  }));
  envScene.add(skyEnv);
  return {envScene,update(dir,weather,wet,dust,fog,ms){
    u.horizon.value.copy(fog).convertLinearToSRGB();
    u.sunRay.value.copy(dir);
    u.storm.value=wet?1:0;
    u.haze.value=dust?1:0;
    u.cloudCover.value=wet ? 1 : (weather?.cover ?? .22);
    u.drift.value=(ms%86400000)*.000003;
  }};
}

// Haze and dust stay near the ground: the density falls by a factor e every
// 1,500 metres. This is the average over a line from the camera down to the
// ground, as a share of the density at the ground.
const LAYER = 1500;
export const hazeShare = height => height > 1 ? LAYER/height*(1-Math.exp(-height/LAYER)) : 1;
