import * as THREE from 'three';

const TAU = Math.PI * 2;

function makeGrainTexture(rand) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const image = context.createImageData(256, 256);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 224 + Math.floor(rand() * 31);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  context.globalAlpha = 0.14;
  context.lineWidth = 0.55;
  for (let i = 0; i < 150; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const length = 5 + rand() * 24;
    context.strokeStyle = rand() > 0.45 ? '#ffffff' : '#71808a';
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + length * 0.45, y + (rand() - 0.5) * 3, x + length, y + (rand() - 0.5) * 2);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = '纸张 · 固定纤维与细腻颗粒';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function signedPower(value, power) {
  return Math.sign(value) * Math.abs(value) ** power;
}

function extruded(shape, depth = 0.025) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 8,
    steps: 1,
  });
  geometry.computeVertexNormals();
  return geometry;
}

function ribbonShape(height, width, lean, bend = 0) {
  const left = [];
  const right = [];
  const segments = 14;
  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments;
    const center = lean * u * u + Math.sin(u * Math.PI) * bend;
    const half = width * (1 - u * 0.82) * 0.5;
    left.push([center - half, height * u]);
    right.push([center + half, height * u]);
  }
  const shape = new THREE.Shape();
  shape.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < left.length; i += 1) shape.lineTo(left[i][0], left[i][1]);
  for (let i = right.length - 1; i >= 0; i -= 1) shape.lineTo(right[i][0], right[i][1]);
  shape.closePath();
  return shape;
}

function leafGeometry(length, width) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-width, length * 0.28, -width * 0.65, length * 0.78, 0, length);
  shape.bezierCurveTo(width * 0.65, length * 0.78, width, length * 0.28, 0, 0);
  return extruded(shape, 0.016);
}

export function createPaperKit(rand) {
  const grain = makeGrainTexture(rand);
  const ownedMaterials = new Set();

  function paperMaterial(
    color,
    { map = null, grainScale = 1, side = THREE.FrontSide, positionGrain = false, emissive = 0x000000, emissiveIntensity = 0 } = {},
  ) {
    const material = new THREE.MeshStandardMaterial({
      color,
      map,
      roughness: 0.98,
      metalness: 0,
      side,
      emissive,
      emissiveIntensity,
    });
    const scale = { value: grainScale };
    const uvExpression = positionGrain ? 'position.yz * 6.0' : 'uv';
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uPaperGrain = { value: grain };
      shader.uniforms.uPaperScale = scale;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vPaperUv;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvPaperUv = ${uvExpression};`);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 vPaperUv;\nuniform sampler2D uPaperGrain;\nuniform float uPaperScale;',
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float paperValue = texture2D(uPaperGrain, vPaperUv * uPaperScale).r;
          diffuseColor.rgb *= 0.90 + paperValue * 0.16;`,
        );
    };
    material.customProgramCacheKey = () => `paper-standard-v2-${positionGrain ? 1 : 0}`;
    ownedMaterials.add(material);
    return material;
  }

  function mesh(geometry, color, options = {}) {
    const result = new THREE.Mesh(geometry, paperMaterial(color, options));
    result.castShadow = options.castShadow !== false;
    result.receiveShadow = true;
    return result;
  }

  function organicOpening(rx, ry, centerY, phase) {
    const points = [];
    const segments = 112;
    for (let i = 0; i < segments; i += 1) {
      const a = (i / segments) * TAU;
      const wave = 1 + Math.sin(a * 5 + phase) * 0.032 + Math.cos(a * 3 - phase) * 0.022;
      points.push([
        signedPower(Math.cos(a), 0.57) * rx * wave,
        centerY + signedPower(Math.sin(a), 0.62) * ry * (1 + Math.sin(a * 4 + phase) * 0.035),
      ]);
    }
    return points.reverse();
  }

  function createFrame({ rx, ry, centerY, phase, color, z }) {
    const shape = new THREE.Shape();
    shape.moveTo(-30, -12);
    shape.lineTo(30, -12);
    shape.lineTo(30, 15);
    shape.lineTo(-30, 15);
    shape.closePath();
    const hole = new THREE.Path();
    const points = organicOpening(rx, ry, centerY, phase);
    hole.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) hole.lineTo(points[i][0], points[i][1]);
    hole.closePath();
    shape.holes.push(hole);
    const result = mesh(extruded(shape, 0.04), color, { grainScale: 0.22, side: THREE.DoubleSide });
    result.position.z = z;
    result.name = `水景纸层 · ${z}`;
    return result;
  }

  function createSandBand({ y, amplitude, phase, color, z }) {
    const shape = new THREE.Shape();
    shape.moveTo(-24, -5);
    const segments = 96;
    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments;
      const x = -24 + u * 48;
      const top = y + Math.sin(u * TAU * 3 + phase) * amplitude + Math.cos(u * TAU * 7 - phase) * amplitude * 0.28;
      shape.lineTo(x, top);
    }
    shape.lineTo(24, -5);
    shape.closePath();
    const result = mesh(extruded(shape, 0.035), color, { grainScale: 0.5, side: THREE.DoubleSide });
    result.position.z = z;
    return result;
  }

  function createPlant({ height, color, lean, phase }) {
    const group = new THREE.Group();
    group.userData.phase = phase;
    const shades = [color, new THREE.Color(color).offsetHSL(0.01, -0.02, 0.07), new THREE.Color(color).offsetHSL(-0.01, 0.01, -0.055)];
    for (let stem = 0; stem < 3; stem += 1) {
      const stemHeight = height * (0.72 + stem * 0.14);
      const stemLean = lean + (stem - 1) * 0.11;
      const stemMesh = mesh(extruded(ribbonShape(stemHeight, 0.045, stemLean, 0.035), 0.018), shades[stem], {
        grainScale: 2,
        side: THREE.DoubleSide,
      });
      stemMesh.position.set((stem - 1) * 0.075, 0, stem * 0.018);
      group.add(stemMesh);
      for (let leaf = 0; leaf < 3; leaf += 1) {
        const u = 0.3 + leaf * 0.2;
        const side = (leaf + stem) % 2 ? 1 : -1;
        const leafMesh = mesh(leafGeometry(stemHeight * 0.25, stemHeight * 0.085), shades[(stem + leaf + 1) % 3], {
          grainScale: 2,
          side: THREE.DoubleSide,
        });
        leafMesh.position.set((stem - 1) * 0.075 + stemLean * u * u, stemHeight * u, 0.025 + stem * 0.018);
        leafMesh.rotation.z = side * (-0.82 + leaf * 0.08);
        group.add(leafMesh);
      }
    }
    return group;
  }

  function createCoral({ color, height, phase }) {
    const group = new THREE.Group();
    for (let branch = 0; branch < 5; branch += 1) {
      const offset = branch - 2;
      const branchHeight = height * (0.64 + (2 - Math.abs(offset)) * 0.17);
      const geometry = extruded(ribbonShape(branchHeight, 0.075, offset * 0.15, Math.sin(phase + branch) * 0.055), 0.028);
      const piece = mesh(geometry, new THREE.Color(color).offsetHSL(offset * 0.012, 0, offset * 0.018), {
        grainScale: 2.5,
        side: THREE.DoubleSide,
      });
      piece.position.x = offset * 0.075;
      piece.position.z = branch * 0.012;
      group.add(piece);
    }
    return group;
  }

  function createBubble(radius, color) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius, 0, TAU, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, radius * 0.68, 0, TAU, true);
    shape.holes.push(hole);
    const result = mesh(extruded(shape, 0.014), color, { grainScale: 4, side: THREE.DoubleSide, castShadow: false });
    result.receiveShadow = false;
    return result;
  }

  function applyFishPaper(root) {
    const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0x123c5c, side: THREE.BackSide });
    edgeMaterial.name = '蓝吊 · 深蓝切纸边缘';
    edgeMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed += normal * 0.0028;',
      );
    };
    edgeMaterial.customProgramCacheKey = () => 'paper-cut-edge-v1';
    ownedMaterials.add(edgeMaterial);
    const additions = [];
    root.traverse((object) => {
      if (!object.isMesh) return;
      object.frustumCulled = false;
      object.castShadow = !/Eye|眼/.test(object.name);
      object.receiveShadow = true;
      const sources = Array.isArray(object.material) ? object.material : [object.material];
      const converted = sources.map((source) => {
        const isEye = /Eye|眼白|瞳孔|眼神/.test(source.name || object.name);
        const tint = source.map ? new THREE.Color(0xffffff) : source.color?.clone() ?? new THREE.Color(0xffffff);
        return paperMaterial(tint, {
          map: source.map ?? null,
          grainScale: isEye ? 5 : 1.6,
          positionGrain: !source.map,
          side: THREE.DoubleSide,
        });
      });
      object.material = Array.isArray(object.material) ? converted : converted[0];
      if (object.isSkinnedMesh) {
        const edge = object.clone(false);
        edge.name = '蓝吊 · 同步蒙皮纸边';
        edge.material = edgeMaterial;
        edge.castShadow = false;
        edge.receiveShadow = false;
        edge.frustumCulled = false;
        edge.bind(object.skeleton, object.bindMatrix);
        additions.push({ parent: object.parent, edge });
      }
    });
    additions.forEach(({ parent, edge }) => parent.add(edge));
  }

  function dispose() {
    grain.dispose();
    ownedMaterials.forEach((material) => material.dispose());
  }

  return { paperMaterial, mesh, createFrame, createSandBand, createPlant, createCoral, createBubble, applyFishPaper, dispose };
}
