import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { GUI } from 'lil-gui';

import { computeSection, computeEdgeLengths, sphericalToNormal, normalToSpherical } from './SectionMath.js';
import { TETRA_VERTICES_ARRAY, VERTEX_NAMES, EDGE_INDICES, EDGE_NAMES, PRESETS } from './Presets.js';

const EPS = 1e-7;

export class App {
  constructor(container) {
    this.container = container;
    this.theta = 0;
    this.phi = 0;
    this.distance = 0.4;
    this.planeOpacity = 0.35;
    this.labelFontSize = 13;
    this.sectionResult = { points: [], type: '无交线' };
    this.isDraggingPlane = false;
    this.isDraggingNormal = false;
    this.dragStart = new THREE.Vector2();
    this.dragStartDistance = 0;
    this.dragStartTheta = 0;
    this.dragStartPhi = 0;
    this.paused = false;

    this.tetraVertices = [];
    for (let i = 0; i < 4; i++) {
      this.tetraVertices.push(new THREE.Vector3(
        TETRA_VERTICES_ARRAY[i * 3],
        TETRA_VERTICES_ARRAY[i * 3 + 1],
        TETRA_VERTICES_ARRAY[i * 3 + 2],
      ));
    }

    this.init();
  }

  init() {
    this.initScene();
    this.initTetrahedron();
    this.initCuttingPlane();
    this.initSectionMesh();
    this.initLabels();
    this.initControls();
    this.initGUI();
    this.initEventListeners();
    this.updateSection();
    this.animate();
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a2e);

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(3, 2.5, 3);
    this.camera.lookAt(0, 0.3, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(window.innerWidth, window.innerHeight);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.top = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    this.container.appendChild(this.labelRenderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(5, 8, 5);
    this.scene.add(dirLight);

    const gridHelper = new THREE.GridHelper(6, 12, 0x444466, 0x222244);
    gridHelper.position.y = -0.5;
    this.scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(1.5);
    axesHelper.position.set(-2, -0.5, -2);
    this.scene.add(axesHelper);
  }

  initTetrahedron() {
    const geometry = new THREE.BufferGeometry();
    const vertices = new Float32Array([
      ...this.tetraVertices[0].toArray(),
      ...this.tetraVertices[1].toArray(),
      ...this.tetraVertices[2].toArray(),
      ...this.tetraVertices[0].toArray(),
      ...this.tetraVertices[2].toArray(),
      ...this.tetraVertices[3].toArray(),
      ...this.tetraVertices[0].toArray(),
      ...this.tetraVertices[3].toArray(),
      ...this.tetraVertices[1].toArray(),
      ...this.tetraVertices[1].toArray(),
      ...this.tetraVertices[3].toArray(),
      ...this.tetraVertices[2].toArray(),
    ]);

    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshPhysicalMaterial({
      color: 0x4a90d9,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
      roughness: 0.4,
      metalness: 0.1,
    });

    this.tetraMesh = new THREE.Mesh(geometry, material);
    this.scene.add(this.tetraMesh);

    const edgesGeo = new THREE.EdgesGeometry(geometry);
    const edgesMat = new THREE.LineBasicMaterial({ color: 0x8ec8f0, linewidth: 2 });
    this.tetraEdges = new THREE.LineSegments(edgesGeo, edgesMat);
    this.scene.add(this.tetraEdges);

    this.tetraVertexMeshes = [];
    const sphereGeo = new THREE.SphereGeometry(0.04, 16, 16);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    for (const v of this.tetraVertices) {
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.copy(v);
      this.scene.add(sphere);
      this.tetraVertexMeshes.push(sphere);
    }
  }

  initCuttingPlane() {
    const planeGeo = new THREE.PlaneGeometry(4, 4);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0xff6b6b,
      transparent: true,
      opacity: this.planeOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cuttingPlaneMesh = new THREE.Mesh(planeGeo, planeMat);
    this.scene.add(this.cuttingPlaneMesh);

    const borderGeo = new THREE.EdgesGeometry(planeGeo);
    const borderMat = new THREE.LineBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.6 });
    this.cuttingPlaneBorder = new THREE.LineSegments(borderGeo, borderMat);
    this.cuttingPlaneMesh.add(this.cuttingPlaneBorder);

    const arrowDir = new THREE.Vector3(0, 1, 0);
    this.normalArrow = new THREE.ArrowHelper(arrowDir, new THREE.Vector3(0, 0, 0), 1.2, 0xff6b6b, 0.12, 0.06);
    this.cuttingPlaneMesh.add(this.normalArrow);

    const handleGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const handleMat = new THREE.MeshBasicMaterial({ color: 0xff4444 });
    this.normalHandle = new THREE.Mesh(handleGeo, handleMat);
    this.normalHandle.position.set(0, 1.2, 0);
    this.cuttingPlaneMesh.add(this.normalHandle);

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.updateCuttingPlaneTransform();
  }

  updateCuttingPlaneTransform() {
    const normal = sphericalToNormal(this.theta, this.phi);
    const position = normal.clone().multiplyScalar(this.distance);
    this.cuttingPlaneMesh.position.copy(position);

    const up = new THREE.Vector3(0, 1, 0);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(up, normal);
    this.cuttingPlaneMesh.quaternion.copy(quaternion);
  }

  initSectionMesh() {
    this.sectionMesh = null;
    this.sectionLine = null;
    this.sectionVertexMeshes = [];
    this.sectionLabelObjects = [];
    this.sectionEdgeLabelObjects = [];
    this.typeLabelObject = null;
  }

  clearSectionMesh() {
    if (this.sectionMesh) {
      this.scene.remove(this.sectionMesh);
      this.sectionMesh.geometry.dispose();
      this.sectionMesh.material.dispose();
      this.sectionMesh = null;
    }
    if (this.sectionLine) {
      this.scene.remove(this.sectionLine);
      this.sectionLine.geometry.dispose();
      this.sectionLine.material.dispose();
      this.sectionLine = null;
    }
    for (const m of this.sectionVertexMeshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.sectionVertexMeshes = [];

    for (const lo of this.sectionLabelObjects) {
      this.scene.remove(lo);
    }
    this.sectionLabelObjects = [];

    for (const lo of this.sectionEdgeLabelObjects) {
      this.scene.remove(lo);
    }
    this.sectionEdgeLabelObjects = [];

    if (this.typeLabelObject) {
      this.scene.remove(this.typeLabelObject);
      this.typeLabelObject = null;
    }
  }

  rebuildSectionMesh() {
    this.clearSectionMesh();

    const { points, type } = this.sectionResult;

    if (points.length >= 3) {
      const geometry = new THREE.BufferGeometry();
      const positions = [];
      for (let i = 1; i < points.length - 1; i++) {
        positions.push(...points[0].toArray());
        positions.push(...points[i].toArray());
        positions.push(...points[i + 1].toArray());
      }
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      geometry.computeVertexNormals();

      const material = new THREE.MeshBasicMaterial({
        color: 0x51cf66,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.sectionMesh = new THREE.Mesh(geometry, material);
      this.scene.add(this.sectionMesh);

      const linePoints = [...points, points[0]];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(linePoints);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x51cf66, linewidth: 2 });
      this.sectionLine = new THREE.LineLoop(lineGeo, lineMat);
      this.scene.add(this.sectionLine);
    } else if (points.length === 2) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x51cf66, linewidth: 2 });
      this.sectionLine = new THREE.Line(lineGeo, lineMat);
      this.scene.add(this.sectionLine);
    }

    if (points.length >= 1) {
      const sphereGeo = new THREE.SphereGeometry(0.045, 12, 12);
      const sphereMat = new THREE.MeshBasicMaterial({ color: 0x51cf66 });
      for (const p of points) {
        const sphere = new THREE.Mesh(sphereGeo, sphereMat);
        sphere.position.copy(p);
        this.scene.add(sphere);
        this.sectionVertexMeshes.push(sphere);
      }
    }

    this.buildSectionLabels(points, type);
  }

  buildSectionLabels(points, type) {
    const lengths = computeEdgeLengths(points);

    for (let i = 0; i < points.length; i++) {
      const div = document.createElement('div');
      div.className = 'vertex-label';
      div.textContent = `P${i + 1}`;
      div.style.fontSize = this.labelFontSize + 'px';
      const label = new CSS2DObject(div);
      label.position.copy(points[i]);
      label.position.y += 0.08;
      this.scene.add(label);
      this.sectionLabelObjects.push(label);
    }

    if (points.length >= 2) {
      const edgeCount = points.length === 2 ? 1 : lengths.length;
      for (let i = 0; i < edgeCount; i++) {
        const j = (i + 1) % points.length;
        const mid = new THREE.Vector3().addVectors(points[i], points[j]).multiplyScalar(0.5);
        const div = document.createElement('div');
        div.className = 'edge-label';
        div.textContent = lengths[i].toFixed(2);
        div.style.fontSize = (this.labelFontSize - 1) + 'px';
        const label = new CSS2DObject(div);
        label.position.copy(mid);

        if (points.length >= 3) {
          const normal = sphericalToNormal(this.theta, this.phi);
          const edgeDir = new THREE.Vector3().subVectors(points[j], points[i]).normalize();
          const offset = new THREE.Vector3().crossVectors(normal, edgeDir).normalize().multiplyScalar(0.06);
          label.position.add(offset);
        } else {
          label.position.y += 0.05;
        }

        this.scene.add(label);
        this.sectionEdgeLabelObjects.push(label);
      }
    }

    let labelPos;
    if (points.length > 0) {
      labelPos = new THREE.Vector3();
      for (const p of points) labelPos.add(p);
      labelPos.divideScalar(points.length);
    } else {
      const normal = sphericalToNormal(this.theta, this.phi);
      labelPos = normal.clone().multiplyScalar(this.distance);
    }

    const div = document.createElement('div');
    div.className = 'section-type-label';
    div.textContent = type;
    div.style.fontSize = (this.labelFontSize + 2) + 'px';
    const label = new CSS2DObject(div);
    label.position.copy(labelPos);
    label.position.y += 0.15;
    this.scene.add(label);
    this.typeLabelObject = label;
  }

  updateLabelFontSize() {
    for (const lo of this.sectionLabelObjects) {
      lo.element.style.fontSize = this.labelFontSize + 'px';
    }
    for (const lo of this.sectionEdgeLabelObjects) {
      lo.element.style.fontSize = (this.labelFontSize - 1) + 'px';
    }
    if (this.typeLabelObject) {
      this.typeLabelObject.element.style.fontSize = (this.labelFontSize + 2) + 'px';
    }
  }

  initLabels() {
    this.tetraLabelObjects = [];
    for (let i = 0; i < 4; i++) {
      const div = document.createElement('div');
      div.className = 'section-type-label';
      div.textContent = VERTEX_NAMES[i];
      div.style.fontSize = '14px';
      div.style.color = '#ffe066';
      const label = new CSS2DObject(div);
      label.position.copy(this.tetraVertices[i]);
      label.position.y += 0.1;
      this.scene.add(label);
      this.tetraLabelObjects.push(label);
    }

    this.edgeLabelObjects = [];
    for (let i = 0; i < EDGE_INDICES.length; i++) {
      const [a, b] = EDGE_INDICES[i];
      const mid = new THREE.Vector3().addVectors(this.tetraVertices[a], this.tetraVertices[b]).multiplyScalar(0.5);
      const dist = this.tetraVertices[a].distanceTo(this.tetraVertices[b]);
      const div = document.createElement('div');
      div.className = 'edge-label';
      div.textContent = `${EDGE_NAMES[i]}=${dist.toFixed(2)}`;
      div.style.fontSize = '11px';
      div.style.color = '#8ec8f0';
      const label = new CSS2DObject(div);
      label.position.copy(mid);
      this.scene.add(label);
      this.edgeLabelObjects.push(label);
    }
  }

  initControls() {
    this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.target.set(0, 0.3, 0);
    this.orbitControls.update();
  }

  initGUI() {
    const gui = new GUI({ title: '截面控制', width: 280 });
    gui.domElement.style.marginRight = '4px';

    const params = {
      theta: this.theta,
      phi: this.phi,
      distance: this.distance,
      opacity: this.planeOpacity,
      fontSize: this.labelFontSize,
      preset: 0,
      exportType: () => this.exportSectionType(),
      pause: false,
    };

    const planeFolder = gui.addFolder('截面平面');
    planeFolder.add(params, 'theta', 0, Math.PI, 0.01).name('法向极角 θ').onChange((v) => {
      this.theta = v;
      this.updateSection();
    });
    planeFolder.add(params, 'phi', -Math.PI, Math.PI, 0.01).name('法向方位角 φ').onChange((v) => {
      this.phi = v;
      this.updateSection();
    });
    planeFolder.add(params, 'distance', -2, 2, 0.01).name('平面距离 d').onChange((v) => {
      this.distance = v;
      this.updateSection();
    });
    planeFolder.open();

    const displayFolder = gui.addFolder('显示');
    displayFolder.add(params, 'opacity', 0.05, 0.8, 0.01).name('截面平面透明度').onChange((v) => {
      this.planeOpacity = v;
      this.cuttingPlaneMesh.material.opacity = v;
    });
    displayFolder.add(params, 'fontSize', 10, 20, 1).name('标注字号').onChange((v) => {
      this.labelFontSize = v;
      this.updateLabelFontSize();
    });
    displayFolder.open();

    const presetFolder = gui.addFolder('预设场景');
    const presetNames = PRESETS.map((p) => p.name);
    presetFolder.add(params, 'preset', presetNames).name('选择预设').onChange((v) => {
      const idx = presetNames.indexOf(v);
      if (idx >= 0) this.applyPreset(idx);
    });

    for (let i = 0; i < PRESETS.length; i++) {
      const p = PRESETS[i];
      presetFolder.add({
        btn: () => this.applyPreset(i),
      }, 'btn').name(p.name);
    }
    presetFolder.open();

    const actionsFolder = gui.addFolder('操作');
    actionsFolder.add(params, 'pause').name('暂停').onChange((v) => {
      this.paused = v;
    });
    actionsFolder.add(params, 'exportType').name('导出截面类型');
    actionsFolder.open();

    this.guiParams = params;
    this.gui = gui;
  }

  applyPreset(index) {
    const preset = PRESETS[index];
    this.theta = preset.theta;
    this.phi = preset.phi;
    this.distance = preset.distance;

    this.guiParams.theta = preset.theta;
    this.guiParams.phi = preset.phi;
    this.guiParams.distance = preset.distance;
    this.gui.controllersRecursive().forEach((c) => c.updateDisplay());

    this.updateSection();
  }

  exportSectionType() {
    const text = this.sectionResult.type;
    const toast = document.getElementById('export-toast');
    toast.textContent = `截面类型: ${text}`;
    toast.style.display = 'block';
    setTimeout(() => { toast.style.display = 'none'; }, 2500);

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  updateSection() {
    const normal = sphericalToNormal(this.theta, this.phi);
    this.sectionResult = computeSection(this.tetraVertices, normal, this.distance);
    this.updateCuttingPlaneTransform();
    this.rebuildSectionMesh();
  }

  initEventListeners() {
    const canvas = this.renderer.domElement;

    canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    window.addEventListener('resize', () => this.onResize());
  }

  getMouseNDC(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  onPointerDown(e) {
    if (this.paused) return;
    this.getMouseNDC(e);
    this.raycaster.setFromCamera(this.mouse, this.camera);

    const normalHits = this.raycaster.intersectObject(this.normalHandle, false);
    if (normalHits.length > 0) {
      this.isDraggingNormal = true;
      this.orbitControls.enabled = false;
      this.dragStart.set(e.clientX, e.clientY);
      this.dragStartTheta = this.theta;
      this.dragStartPhi = this.phi;
      return;
    }

    const planeHits = this.raycaster.intersectObject(this.cuttingPlaneMesh, false);
    if (planeHits.length > 0) {
      this.isDraggingPlane = true;
      this.orbitControls.enabled = false;
      this.dragStart.set(e.clientX, e.clientY);
      this.dragStartDistance = this.distance;
      return;
    }
  }

  onPointerMove(e) {
    if (!this.isDraggingPlane && !this.isDraggingNormal) return;

    const dx = (e.clientX - this.dragStart.x) / window.innerWidth;
    const dy = (e.clientY - this.dragStart.y) / window.innerHeight;

    if (this.isDraggingPlane) {
      const normal = sphericalToNormal(this.theta, this.phi);
      const cameraRight = new THREE.Vector3();
      const cameraUp = new THREE.Vector3();
      this.camera.getWorldDirection(new THREE.Vector3());
      cameraRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
      cameraUp.setFromMatrixColumn(this.camera.matrixWorld, 1);

      const dragVector = new THREE.Vector3()
        .addScaledVector(cameraRight, dx * 4)
        .addScaledVector(cameraUp, -dy * 4);

      const deltaDistance = dragVector.dot(normal);
      this.distance = this.dragStartDistance + deltaDistance;
      this.distance = THREE.MathUtils.clamp(this.distance, -2, 2);
      this.guiParams.distance = this.distance;
      this.gui.controllersRecursive().forEach((c) => c.updateDisplay());
      this.updateSection();
    }

    if (this.isDraggingNormal) {
      this.phi = this.dragStartPhi + dx * Math.PI * 2;
      this.theta = this.dragStartTheta + dy * Math.PI;
      this.theta = THREE.MathUtils.clamp(this.theta, 0.01, Math.PI - 0.01);
      this.guiParams.theta = this.theta;
      this.guiParams.phi = this.phi;
      this.gui.controllersRecursive().forEach((c) => c.updateDisplay());
      this.updateSection();
    }
  }

  onPointerUp() {
    this.isDraggingPlane = false;
    this.isDraggingNormal = false;
    this.orbitControls.enabled = true;
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.labelRenderer.setSize(window.innerWidth, window.innerHeight);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (!this.paused) {
      this.orbitControls.update();
    }
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }
}
