"use client";

import { useEffect, useRef } from "react";

export default function Scene3D({ variant }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    let animationFrame = 0;
    let renderer;
    let scene;
    let camera;
    let objects = [];

    const pointer = { x: 0, y: 0 };
    const onPointerMove = event => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    };

    const resize = () => {
      if (!renderer || !camera) return;

      const width = window.innerWidth;
      const height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);

      const halfHeight =
        camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
      const halfWidth = halfHeight * camera.aspect;
      const scale = width < 700 ? 0.78 : 1;

      objects.forEach(({ group, x, y, size }) => {
        group.position.set(x * halfWidth, y * halfHeight, 0);
        group.scale.setScalar(size * scale);
      });
    };

    const initialize = async () => {
      const THREE = await import("three");
      if (!active || !canvasRef.current) return;

      try {
        renderer = new THREE.WebGLRenderer({
          canvas: canvasRef.current,
          alpha: true,
          antialias: true,
          powerPreference: "low-power"
        });
      } catch (error) {
        console.warn(
          "RankPilot's 3D background is unavailable; showing the static backdrop instead.",
          error
        );
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setClearColor(0x000000, 0);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(
        44,
        window.innerWidth / window.innerHeight,
        0.1,
        100
      );
      camera.position.z = 10;

      scene.add(new THREE.AmbientLight(0xffffff, 1.15));

      const keyLight = new THREE.PointLight(0x8ca8ff, 18, 30);
      keyLight.position.set(-5, 6, 8);
      scene.add(keyLight);

      const fillLight = new THREE.PointLight(0x7dd9c7, 12, 28);
      fillLight.position.set(6, -4, 5);
      scene.add(fillLight);

      const definitions = [
        {
          geometry: new THREE.TorusKnotGeometry(1, 0.25, 88, 10, 2, 3),
          color: 0x7c91ff,
          x: -0.78,
          y: 0.37,
          size: 0.86
        },
        {
          geometry: new THREE.IcosahedronGeometry(1.05, 1),
          color: 0x65c9ba,
          x: 0.78,
          y: -0.34,
          size: 0.92
        },
        {
          geometry: new THREE.TorusGeometry(0.82, 0.24, 18, 56),
          color: 0xf0af88,
          x: 0.53,
          y: 0.61,
          size: 0.43
        }
      ];

      objects = definitions.map(({ geometry, color, x, y, size }, index) => {
        const group = new THREE.Group();
        const surface = new THREE.MeshPhysicalMaterial({
          color,
          metalness: 0.22,
          roughness: 0.24,
          clearcoat: 0.85,
          clearcoatRoughness: 0.18,
          transparent: true,
          opacity: 0.25,
          depthWrite: false
        });
        const wireframe = new THREE.MeshBasicMaterial({
          color,
          wireframe: true,
          transparent: true,
          opacity: 0.22,
          depthWrite: false
        });

        group.add(new THREE.Mesh(geometry, surface));
        group.add(new THREE.Mesh(geometry, wireframe));

        const orbit = new THREE.Mesh(
          new THREE.TorusGeometry(1.5, 0.012, 8, 88),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.28
          })
        );
        orbit.rotation.set(0.8 + index * 0.35, 0.25, 0.4);
        group.add(orbit);
        scene.add(group);

        return { group, x, y, size, index };
      });

      resize();
      window.addEventListener("resize", resize);

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (!reducedMotion) {
        window.addEventListener("pointermove", onPointerMove, {
          passive: true
        });
      }

      const render = elapsed => {
        if (!active) return;

        objects.forEach(({ group, index }) => {
          if (!reducedMotion) {
            group.rotation.x =
              Math.sin(elapsed * 0.00018 + index) * 0.16 + pointer.y * 0.025;
            group.rotation.y =
              elapsed * (index % 2 === 0 ? 0.00012 : -0.0001) +
              pointer.x * 0.035;
            group.rotation.z = Math.cos(elapsed * 0.00012 + index) * 0.08;
          }
        });

        renderer.render(scene, camera);
        if (!reducedMotion) {
          animationFrame = window.requestAnimationFrame(render);
        }
      };

      render(0);
    };

    initialize().catch(error => {
      if (active) {
        console.error("Could not initialize RankPilot's 3D background.", error);
      }
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);

      if (scene) {
        scene.traverse(object => {
          if (object.geometry) object.geometry.dispose();
          if (object.material) {
            const materials = Array.isArray(object.material)
              ? object.material
              : [object.material];
            materials.forEach(material => material.dispose());
          }
        });
      }

      if (renderer) renderer.dispose();
    };
  }, []);

  return (
    <div
      className={`webgl-scene webgl-scene-${variant}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
