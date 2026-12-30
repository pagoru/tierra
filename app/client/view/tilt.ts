import * as THREE from "three";

/** Which parts of the view are soft, in CSS pixels. */
export type Bands = {
  /** How far down the bars at the top reach: soft in full. */
  head: number;
  /** How far into the view the softness fades out, as a part of its height. */
  size: number;
  blur: number;
};

/** The height of the bar at the bottom. */
const BAR = 56;

/** The blur at `y` of a view `height` high, for what lies over the view and is not drawn by it. */
export function softness({ head, size, blur }: Bands, y: number, height: number) {
  const reach = Math.max(1, size * height);
  const near = (v: number) => Math.min(1, Math.max(0, v));
  return blur * Math.max(1 - near((y - head) / reach), near((y - (height - BAR - reach)) / reach));
}

/**
 * Tilt-shift, drawn by the view itself. A CSS `backdrop-filter` in WebKitGTK also picks up what
 * lies over it, which gave the text of the header a halo.
 */
export class Tilt {
  private frame?: THREE.FramebufferTexture;
  private half = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private camera = new THREE.OrthographicCamera();
  private material = new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      map: { value: null },
      step: { value: new THREE.Vector2() },
      height: { value: 1 },
      head: { value: 0 },
      reach: { value: 0 },
      blur: { value: 0 },
    },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D map;
      uniform vec2 step;
      uniform float height, head, reach, blur;
      varying vec2 at;
      void main() {
        float y = (1.0 - at.y) * height;
        float top = 1.0 - clamp((y - head) / reach, 0.0, 1.0);
        float bottom = clamp((y - (height - ${BAR}.0 - reach)) / reach, 0.0, 1.0);
        float sigma = blur * max(top, bottom);
        vec4 sum = texture2D(map, at);
        float total = 1.0;
        if (sigma > 0.05) {
          for (int i = 1; i <= 16; i++) {
            float far = float(i) * 2.5 / 16.0;
            float weight = exp(-0.5 * far * far);
            vec2 to = step * far * sigma;
            sum += (texture2D(map, at + to) + texture2D(map, at - to)) * weight;
            total += 2.0 * weight;
          }
        }
        gl_FragColor = sum / total;
      }`,
  });
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);

  /** Softens what the renderer has just drawn on its canvas. */
  apply(renderer: THREE.WebGLRenderer, { head, size, blur }: Bands) {
    const { x: width, y: height } = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.frame?.image.width !== width || this.frame.image.height !== height) {
      this.frame?.dispose();
      this.frame = new THREE.FramebufferTexture(width, height);
      this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
      this.half.setSize(width, height);
    }
    renderer.copyFramebufferToTexture(this.frame);
    const tall = height / renderer.getPixelRatio();
    const set = this.material.uniforms;
    set.height.value = tall;
    set.head.value = head;
    set.reach.value = Math.max(1, size * tall);
    set.blur.value = blur;
    // Across into a buffer, then down onto the canvas.
    set.map.value = this.frame;
    set.step.value.set(renderer.getPixelRatio() / width, 0);
    renderer.setRenderTarget(this.half);
    renderer.render(this.quad, this.camera);
    set.map.value = this.half.texture;
    set.step.value.set(0, renderer.getPixelRatio() / height);
    renderer.setRenderTarget(null);
    renderer.render(this.quad, this.camera);
  }

  close() {
    this.frame?.dispose();
    this.half.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
