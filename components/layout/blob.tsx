'use client';

import { useRef, useEffect, Suspense } from 'react';
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Helper – assert that the mount element exists (it always does here)  */
/* ------------------------------------------------------------------ */
function assertMount(el: HTMLDivElement | null): asserts el is HTMLDivElement {
  if (!el) throw new Error('Mount element is missing');
}

/* ------------------------------------------------------------------ */
/* GenerativeArtScene ------------------------------------------------ */
/* ------------------------------------------------------------------ */
export function GenerativeArtScene() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const currentMount = mountRef.current;
    assertMount(currentMount);               // <-- guarantees non-null

    /* ---------- three.js setup ---------- */
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      75,
      currentMount.clientWidth / currentMount.clientHeight,
      0.1,
      1000
    );
    camera.position.z = 3;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    currentMount.appendChild(renderer.domElement);

    /* ---------- geometry + shader material ---------- */
    const geometry = new THREE.IcosahedronGeometry(1.2, 64);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        // light position in VIEW space (camera-relative), updated each frame
        lightPosition: { value: new THREE.Vector3(-2.5, 2.5, 1.5) },
      },
      vertexShader: /* glsl */ `
        uniform float time;
        varying vec3 vViewNormal;
        varying vec3 vViewPosition;

        // ---- Perlin noise (unchanged) ----
        vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
        vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

        float snoise(vec3 v) {
          const vec2 C = vec2(1.0/6.0, 1.0/3.0);
          const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
          vec3 i  = floor(v + dot(v, C.yyy));
          vec3 x0 =   v - i + dot(i, C.xxx);
          vec3 g  = step(x0.yzx, x0.xyz);
          vec3 l  = 1.0 - g;
          vec3 i1 = min(g.xyz, l.zxy);
          vec3 i2 = max(g.xyz, l.zxy);
          vec3 x1 = x0 - i1 + C.xxx;
          vec3 x2 = x0 - i2 + C.yyy;
          vec3 x3 = x0 - D.yyy;
          i = mod289(i);
          vec4 p = permute(permute(permute(
                     i.z + vec4(0.0, i1.z, i2.z, 1.0))
                   + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                   + i.x + vec4(0.0, i1.x, i2.x, 1.0));
          float n_ = 0.142857142857;
          vec3  ns = n_ * D.wyz - D.xzx;
          vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
          vec4 x_ = floor(j * ns.z);
          vec4 y_ = floor(j - 7.0 * x_);
          vec4 x = x_*ns.x + ns.yyyy;
          vec4 y = y_*ns.x + ns.yyyy;
          vec4 h = 1.0 - abs(x) - abs(y);
          vec4 b0 = vec4(x.xy, y.xy);
          vec4 b1 = vec4(x.zw, y.zw);
          vec4 s0 = floor(b0)*2.0 + 1.0;
          vec4 s1 = floor(b1)*2.0 + 1.0;
          vec4 sh = -step(h, vec4(0.0));
          vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
          vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
          vec3 p0 = vec3(a0.xy,h.x);
          vec3 p1 = vec3(a0.zw,h.y);
          vec3 p2 = vec3(a1.xy,h.z);
          vec3 p3 = vec3(a1.zw,h.w);
          vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
          p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
          vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
          m = m * m;
          return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3) ) );
        }

        // Same displacement as before: push each point along its sphere normal
        vec3 displace(vec3 p) {
          return p + normalize(p) * snoise(p * 2.0 + time * 0.5) * 0.2;
        }

        void main() {
          vec3 displaced = displace(position);

          // Recompute the normal of the *displaced* surface via finite differences
          // so the ripples catch light correctly.
          vec3 n = normalize(normal);
          vec3 t = normalize(cross(n, abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 b = cross(n, t);
          float e = 0.01;
          vec3 dn = normalize(cross(displace(position + t * e) - displaced,
                                    displace(position + b * e) - displaced));
          if (dot(dn, n) < 0.0) dn = -dn;

          // Everything in view space so shading stays fixed relative to the camera
          // while the mesh rotates.
          vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
          vViewNormal = normalize(normalMatrix * dn);
          vViewPosition = mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 lightPosition;
        varying vec3 vViewNormal;
        varying vec3 vViewPosition;

        void main() {
          vec3 N = normalize(vViewNormal);
          vec3 V = normalize(-vViewPosition);
          vec3 L = normalize(lightPosition - vViewPosition);
          vec3 H = normalize(L + V);

          float facing = dot(N, V);                       // >0 toward camera, <0 away
          float rim = pow(1.0 - abs(facing), 2.5);        // bounded 0..1
          float diffuse = max(dot(N, L), 0.0);
          float spec = pow(max(dot(N, H), 0.0), 40.0);

          float lum = 0.14 + diffuse * 0.42 + rim * 0.38 + spec * 0.3;

          // Lines on the far side of the blob fade back instead of competing
          float front = smoothstep(-0.35, 0.35, facing);
          lum *= mix(0.3, 1.0, front);

          gl_FragColor = vec4(vec3(clamp(lum, 0.0, 0.92)), 1.0);
        }
      `,
      wireframe: true,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(1.3, 1.3, 1.3);
    scene.add(mesh);

    /* ---------- light (view space, eased toward mouse target) ---------- */
    const lightCurrent = material.uniforms.lightPosition.value as THREE.Vector3;
    const lightTarget = lightCurrent.clone();

    /* ---------- animation loop ---------- */
    let frameId: number;
    const animate = (time: number) => {
      material.uniforms.time.value = time * 0.0003;
      lightCurrent.lerp(lightTarget, 0.05);
      mesh.rotation.y += 0.0005;
      mesh.rotation.x += 0.0002;
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate(0);

    /* ---------- resize handler ---------- */
    const handleResize = () => {
      camera.aspect = currentMount.clientWidth / currentMount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    /* ---------- mouse-move light follow ---------- */
    const handleMouseMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -(e.clientY / window.innerHeight) * 2 + 1;
      // Keep the light in front of the blob (blob sits at view z = -3)
      lightTarget.set(x * 4, y * 4, 1.5);
    };
    window.addEventListener('mousemove', handleMouseMove);

    /* ---------- cleanup ---------- */
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      currentMount.removeChild(renderer.domElement);
      renderer.dispose();
      geometry.dispose();
      material.dispose();
    };
  }, []); // run once

  return <div ref={mountRef} className="size-150 bg-transparent" />;
}

export function Matter() {
  return (
    <Suspense fallback={<div className="size-150 bg-transparent rounded-xl" />}>
      <GenerativeArtScene />
    </Suspense>
  );
}
