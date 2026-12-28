// Ötüken - smooth edges for machines without power to spare (owner 2026-12-24: "netlikler iyi değil"). Multisampling halved the frame
// rate of an integrated chip, so the finished picture is copied once and drawn again: only where light and dark meet is it blended along
// the edge, and flat surfaces get a touch of sharpness back.
import * as THREE from 'three';
const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FS = `uniform sampler2D t; uniform vec2 p; varying vec2 v;
float L( vec3 c ){ return dot( c, vec3( .299, .587, .114 ) ); }
void main(){
	vec3 m = texture2D( t, v ).rgb;
	vec3 a = texture2D( t, v + vec2( -.5, -.5 ) * p ).rgb, b = texture2D( t, v + vec2( .5, -.5 ) * p ).rgb, c = texture2D( t, v + vec2( -.5, .5 ) * p ).rgb, d = texture2D( t, v + vec2( .5, .5 ) * p ).rgb;
	float lm = L( m ), la = L( a ), lb = L( b ), lc = L( c ), ld = L( d );
	float lo = min( lm, min( min( la, lb ), min( lc, ld ) ) ), hi = max( lm, max( max( la, lb ), max( lc, ld ) ) );
	if ( hi - lo < max( .035, hi * .10 ) ) {
		if ( hi - lo < .015 ) { gl_FragColor = vec4( m, 1.0 ); return; }
		gl_FragColor = vec4( clamp( m + clamp( ( m - ( a + b + c + d ) * .25 ) * .10, -.02, .02 ), 0.0, 1.0 ), 1.0 ); return;
	}
	vec2 g = vec2( ( lc + ld ) - ( la + lb ), ( la + lc ) - ( lb + ld ) );
	g = clamp( g / ( min( abs( g.x ), abs( g.y ) ) + max( ( la + lb + lc + ld ) * .03, .008 ) ), -8.0, 8.0 ) * p;
	vec3 e = .5 * ( texture2D( t, v - g * .1667 ).rgb + texture2D( t, v + g * .1667 ).rgb );
	vec3 f = e * .5 + .25 * ( texture2D( t, v - g * .5 ).rgb + texture2D( t, v + g * .5 ).rgb );
	float lf = L( f );
	gl_FragColor = vec4( lf < lo || lf > hi ? e : f, 1.0 );
}`;
export class SmoothEdges {
  constructor() {
    this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.at = new THREE.Vector2(); this.size = new THREE.Vector2(); this.tex = null;
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, p: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, toneMapped: false }); this.mat.userData.now = true;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q); this.scene.matrixWorldAutoUpdate = false;
  }
  draw(r) {
    const s = r.getDrawingBufferSize(this.size);
    if (!this.tex || this.tex.image.width !== s.x || this.tex.image.height !== s.y) {
      this.lost(); this.tex = new THREE.FramebufferTexture(s.x, s.y); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
      this.mat.uniforms.t.value = this.tex; this.mat.uniforms.p.value.set(1 / s.x, 1 / s.y);
    }
    r.copyFramebufferToTexture(this.at, this.tex);
    const c = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.render(this.scene, this.cam); r.autoClear = c; r.shadowMap.autoUpdate = sh;
  }
  lost() { if (this.tex) this.tex.dispose(); this.tex = null; }
}
