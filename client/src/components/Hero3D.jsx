import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { gsap, reducedMotion } from '../lib/motion.js';

const INK = 0x0f2a33;

// Gear outline: `teeth` trapezoid teeth around radius R, with a round hole in the middle.
function gearShape(teeth, R, holeR) {
  const r = R * 0.8;
  const step = (Math.PI * 2) / teeth;
  const shape = new THREE.Shape();
  const pt = (a, rad) => [Math.cos(a) * rad, Math.sin(a) * rad];
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    [pt(a, r), pt(a + step * 0.12, R), pt(a + step * 0.38, R), pt(a + step * 0.5, r)].forEach(([x, y], j) =>
      i === 0 && j === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)
    );
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, holeR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

function nutShape(R, holeR) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, holeR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

// Extruded shape drawn as a translucent body plus crisp ink edges (blueprint look).
function solid(shape, depth) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
  geo.translate(0, 0, -depth / 2);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.55 })));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: INK })));
  return g;
}

/**
 * Hero scene: two meshing gears and a hex nut, drawn in Three.js.
 * - follows the pointer a little (parallax)
 * - GSAP ScrollTrigger twists the whole group as you scroll past the hero
 * - pauses when off-screen or in a background tab, and draws one still frame for reduced-motion users
 * - if WebGL is unavailable the yellow hero simply shows without it
 */
export default function Hero3D() {
  const mount = useRef(null);

  useEffect(() => {
    const el = mount.current;
    if (!el) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return undefined; // no WebGL
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
    camera.position.set(0, 0, 7.5);

    const world = new THREE.Group();
    world.rotation.set(-0.25, 0.35, 0);
    scene.add(world);

    const gearA = solid(gearShape(14, 1.55, 0.55), 0.38);
    gearA.position.set(-0.5, 0.35, 0);
    const gearB = solid(gearShape(9, 1.0, 0.32), 0.38);
    gearB.position.set(1.75, -1.15, 0);
    gearB.rotation.z = Math.PI / 9;
    const nut = solid(nutShape(0.55, 0.22), 0.4);
    nut.position.set(-2.1, -1.6, 0.6);
    world.add(gearA, gearB, nut);

    const small = window.innerWidth < 700;
    const N = small ? 80 : 170;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 12;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1.5;
    }
    const dots = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color: INK, size: 0.045, sizeAttenuation: true })
    );
    world.add(dots);

    const reduce = reducedMotion();
    const pointer = { x: 0, y: 0 };
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      pointer.x = (e.clientX - r.left) / r.width - 0.5;
      pointer.y = (e.clientY - r.top) / r.height - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      world.scale.setScalar(Math.min(1, Math.max(0.62, w / 640)));
      if (reduce) renderer.render(scene, camera);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), { threshold: 0 });
    io.observe(el);

    let raf = 0;
    const clock = new THREE.Clock();
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      gearA.rotation.z += dt * 0.35;
      gearB.rotation.z -= dt * 0.35 * (14 / 9); // meshing gears: smaller one turns faster, the other way
      nut.rotation.x += dt * 0.6;
      nut.rotation.y += dt * 0.4;
      dots.rotation.y += dt * 0.02;
      world.rotation.y += (0.35 + pointer.x * 0.6 - world.rotation.y) * 0.05;
      world.rotation.x += (-0.25 + pointer.y * 0.4 - world.rotation.x) * 0.05;
      renderer.render(scene, camera);
    };

    let ctx;
    if (!reduce) {
      frame();
      ctx = gsap.context(() => {
        gsap.to(world.rotation, {
          z: 0.55,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: true },
        });
      });
    }

    return () => {
      cancelAnimationFrame(raf);
      ctx?.revert();
      window.removeEventListener('pointermove', onMove);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) [].concat(o.material).forEach((m) => m.dispose());
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={mount} className="hero-canvas" aria-hidden="true" />;
}
