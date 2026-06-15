import { Renderer } from './renderer';
import { mat4 } from './math';
import { createSphere, createCheckerTexture, createPlane, createCube, createNormalMap } from './utils/geometry';
import type { Camera, Light, Mesh } from './types';
import { loadOBJ } from './loader';

const WIDTH = 800;
const HEIGHT = 600;

async function main() {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const renderer = new Renderer(WIDTH, HEIGHT);
  renderer.setCanvas(canvas);
  renderer.setCullFace(true);

  const camera: Camera = {
    position: [0, 0, 5],
    target: [0, 0, 0],
    up: [0, 1, 0],
    fov: Math.PI / 4,
    aspect: WIDTH / HEIGHT,
    near: 0.1,
    far: 100,
  };
  renderer.setCamera(camera);
  renderer.setAmbient(0.3, 0.3, 0.3);

  const lights: Light[] = [
    {
      type: 'point',
      position: [3, 3, 3],
      direction: [0, 0, 0],
      color: [1, 1, 1],
      intensity: 1.5,
    },
    {
      type: 'directional',
      position: [0, 0, 0],
      direction: [1, 1, 1],
      color: [0.5, 0.5, 0.8],
      intensity: 0.5,
    },
  ];
  renderer.setLights(lights);

  const checkerTex = createCheckerTexture(256, 32, [1, 0.8, 0.6], [0.6, 0.4, 0.3]);
  renderer.addTexture('checker', checkerTex);

  const normalMapTex = createNormalMap(256, 32);
  renderer.addTexture('normalMap', normalMapTex);

  const sphere = createSphere(1, 32, 16);
  const sphereMat = sphere.materials.get('default');
  if (sphereMat) {
    sphereMat.Kd = [0.9, 0.6, 0.3];
    sphereMat.Ks = [1, 1, 1];
    sphereMat.Ns = 64;
    sphereMat.mapNorm = 'normalMap';
  }

  const floor = createPlane(10, 10);
  const floorMat = floor.materials.get('default');
  if (floorMat) {
    floorMat.Kd = [0.7, 0.7, 0.7];
    floorMat.mapKd = 'checker';
    floorMat.Ns = 8;
    floorMat.mapNorm = 'normalMap';
  }

  const cube = createCube(1.5);
  const cubeMat = cube.materials.get('default');
  if (cubeMat) {
    cubeMat.Kd = [0.3, 0.6, 0.9];
    cubeMat.Ks = [0.8, 0.8, 0.8];
    cubeMat.Ns = 48;
    cubeMat.mapNorm = 'normalMap';
  }

  const zTestPlane1 = createPlane(2.5, 2.5);
  const zTestMat1 = zTestPlane1.materials.get('default')!;
  zTestMat1.Kd = [1, 0.3, 0.3];
  zTestMat1.Ks = [0.5, 0.5, 0.5];
  zTestMat1.Ns = 16;

  const zTestPlane2 = createPlane(2.5, 2.5);
  const zTestMat2 = zTestPlane2.materials.get('default')!;
  zTestMat2.Kd = [0.3, 0.5, 1];
  zTestMat2.Ks = [0.5, 0.5, 0.5];
  zTestMat2.Ns = 16;

  const zTestMat1Model = mat4.create();
  mat4.rotateX(zTestMat1Model, zTestMat1Model, 0);
  const zTestMat2Model = mat4.create();
  mat4.rotateX(zTestMat2Model, zTestMat2Model, Math.PI / 2);

  let currentMesh = sphere;
  let useFloor = true;
  let zTestMode = false;
  let rotation = 0;
  let animate = true;
  let zTestEnabled = true;
  let cullFaceEnabled = true;
  let shadowEnabled = false;
  let normalMapEnabled = false;
  let lastTime = performance.now();
  let frameCount = 0;
  let fpsTime = 0;
  const fpsEl = document.getElementById('fps')!;

  const modelMat = mat4.create();
  const floorModelMat = mat4.create();
  mat4.translate(floorModelMat, floorModelMat, [0, -1.5, 0]);

  function render() {
    const now = performance.now();
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    frameCount++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      const fps = Math.round(frameCount / fpsTime);
      fpsEl.textContent = `FPS: ${fps}`;
      frameCount = 0;
      fpsTime = 0;
    }

    if (animate) {
      rotation += dt * 0.8;
    }

    mat4.identity(modelMat);
    mat4.rotateY(modelMat, modelMat, rotation);
    mat4.rotateX(modelMat, modelMat, rotation * 0.3);

    renderer.clear(0.1, 0.1, 0.15);
    renderer.setZTest(zTestEnabled);
    renderer.setCullFace(cullFaceEnabled);

    if (shadowEnabled && !zTestMode) {
      renderer.beginShadowPass();
      if (useFloor) {
        renderer.setModelMatrix(floorModelMat);
        renderer.drawMesh(floor);
      }
      renderer.setModelMatrix(modelMat);
      renderer.drawMesh(currentMesh);
      renderer.endShadowPass();
    }

    if (zTestMode) {
      renderer.setModelMatrix(zTestMat1Model);
      renderer.drawMesh(zTestPlane1);
      renderer.setModelMatrix(zTestMat2Model);
      renderer.drawMesh(zTestPlane2);
    } else {
      if (useFloor) {
        renderer.setModelMatrix(floorModelMat);
        renderer.drawMesh(floor);
      }
      renderer.setModelMatrix(modelMat);
      renderer.drawMesh(currentMesh);
    }

    renderer.present();

    requestAnimationFrame(render);
  }

  render();

  const toggleZBtn = document.getElementById('toggleZ')!;
  toggleZBtn.addEventListener('click', () => {
    zTestEnabled = !zTestEnabled;
    toggleZBtn.textContent = zTestEnabled ? 'Z-Buffer: 开' : 'Z-Buffer: 关';
  });

  const toggleAnimBtn = document.getElementById('toggleAnim')!;
  toggleAnimBtn.addEventListener('click', () => {
    animate = !animate;
    toggleAnimBtn.textContent = animate ? '动画: 开' : '动画: 关';
  });

  const toggleCullBtn = document.getElementById('toggleCull')!;
  toggleCullBtn.addEventListener('click', () => {
    cullFaceEnabled = !cullFaceEnabled;
    toggleCullBtn.textContent = cullFaceEnabled ? '背面剔除: 开' : '背面剔除: 关';
  });

  const exportBtn = document.getElementById('exportPng')!;
  exportBtn.addEventListener('click', async () => {
    renderer.exportPNG('render.png');
    const hash = await renderer.getSHA256();
    console.log('SHA256:', hash);
    alert('SHA256: ' + hash);
  });

  const loadObjBtn = document.getElementById('loadObjBtn')!;
  loadObjBtn.addEventListener('click', async () => {
    try {
      const mesh = await loadOBJ('/models/cube.obj');
      currentMesh = mesh;
      zTestMode = false;
      useFloor = true;
      console.log('加载 OBJ 成功，三角形数:', mesh.indices.length / 3);
      console.log('材质:', Array.from(mesh.materials.keys()));
    } catch (e) {
      console.error('加载 OBJ 失败:', e);
      alert('加载 OBJ 失败: ' + e);
    }
  });

  const zTestBtn = document.getElementById('zTestBtn')!;
  zTestBtn.addEventListener('click', () => {
    zTestMode = !zTestMode;
    zTestBtn.textContent = zTestMode ? 'Z-测试: 开' : 'Z-测试场景';
    console.log('Z-测试模式:', zTestMode);
  });

  const sphereBtn = document.getElementById('sphereBtn')!;
  sphereBtn.addEventListener('click', () => {
    currentMesh = sphere;
    zTestMode = false;
    useFloor = true;
    console.log('切换到球体，三角形数:', sphere.indices.length / 3);
  });

  const cubeBtn = document.getElementById('cubeBtn')!;
  cubeBtn.addEventListener('click', () => {
    currentMesh = cube;
    zTestMode = false;
    useFloor = true;
    console.log('切换到立方体，三角形数:', cube.indices.length / 3);
  });

  const testClipBtn = document.getElementById('testClipBtn')!;
  testClipBtn.addEventListener('click', () => {
    const testCam = { ...camera };
    testCam.far = 2;
    renderer.setCamera(testCam);
    console.log('远裁剪面设置为 2，测试裁剪效果');
  });

  const resetCamBtn = document.getElementById('resetCamBtn')!;
  resetCamBtn.addEventListener('click', () => {
    renderer.setCamera(camera);
    console.log('相机已重置');
  });

  const toggleShadowBtn = document.getElementById('toggleShadow')!;
  toggleShadowBtn.addEventListener('click', () => {
    shadowEnabled = !shadowEnabled;
    renderer.setShadowEnabled(shadowEnabled);
    toggleShadowBtn.textContent = shadowEnabled ? '阴影映射: 开' : '阴影映射: 关';
  });

  const shadowResSelect = document.getElementById('shadowRes') as HTMLSelectElement;
  shadowResSelect.addEventListener('change', () => {
    const res = parseInt(shadowResSelect.value, 10);
    renderer.setShadowMapResolution(res);
    console.log('Shadow Map 分辨率:', res);
  });

  const toggleNormalMapBtn = document.getElementById('toggleNormalMap')!;
  toggleNormalMapBtn.addEventListener('click', () => {
    normalMapEnabled = !normalMapEnabled;
    renderer.setNormalMapEnabled(normalMapEnabled);
    toggleNormalMapBtn.textContent = normalMapEnabled ? '法线贴图: 开' : '法线贴图: 关';
  });

  (window as any).renderer = renderer;
  (window as any).getHash = () => renderer.getSHA256().then(h => console.log(h));
  (window as any).setMesh = (m: Mesh) => { currentMesh = m; };
}

main().catch(console.error);
