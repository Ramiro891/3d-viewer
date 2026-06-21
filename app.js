// ============================================================
// 3D Viewer — Main Application
// Uses Three.js for WebGL rendering with PBR materials support
// ============================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

// ============================================================
// App State
// ============================================================
const state = {
    models: [],           // { name, size, file, object3D }
    currentModel: null,
    autoRotate: true,
    wireframe: false,
    showGrid: true,
};

// ============================================================
// DOM References
// ============================================================
const DOM = {
    canvas: document.getElementById('three-canvas'),
    loadingOverlay: document.getElementById('loading-overlay'),
    progressBar: document.getElementById('progress-bar'),
    progressText: document.getElementById('progress-text'),
    welcomeScreen: document.getElementById('welcome-screen'),
    viewportContainer: document.getElementById('viewport-container'),
    dropZone: document.getElementById('drop-zone'),
    modelGallery: document.getElementById('model-gallery'),
    galleryGrid: document.getElementById('gallery-grid'),
    fileInput: document.getElementById('file-input'),
    btnUpload: document.getElementById('btn-upload'),
    btnBrowse: document.getElementById('btn-browse'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnResetCamera: document.getElementById('btn-reset-camera'),
    btnAutoRotate: document.getElementById('btn-auto-rotate'),
    btnWireframe: document.getElementById('btn-wireframe'),
    btnGrid: document.getElementById('btn-grid'),
    btnScreenshot: document.getElementById('btn-screenshot'),
    btnBackGallery: document.getElementById('btn-back-gallery'),
    btnToggleLighting: document.getElementById('btn-toggle-lighting'),
    lightingControls: document.getElementById('lighting-controls'),
    modelName: document.getElementById('model-name'),
    statVertices: document.getElementById('stat-vertices'),
    statFaces: document.getElementById('stat-faces'),
    statMaterials: document.getElementById('stat-materials'),
    // Lighting controls
    ambientIntensity: document.getElementById('ambient-intensity'),
    ambientValue: document.getElementById('ambient-value'),
    directionalIntensity: document.getElementById('directional-intensity'),
    directionalValue: document.getElementById('directional-value'),
    envIntensity: document.getElementById('env-intensity'),
    envValue: document.getElementById('env-value'),
    bgColor: document.getElementById('bg-color'),
    toneMapping: document.getElementById('tone-mapping'),
    exposure: document.getElementById('exposure'),
    exposureValue: document.getElementById('exposure-value'),
};

// ============================================================
// Three.js Setup
// ============================================================
let renderer, scene, camera, controls;
let ambientLight, directionalLight, fillLight, rimLight;
let groundGrid;
let envMap = null;

function initThreeJS() {
    // Renderer — high quality for color fidelity
    renderer = new THREE.WebGLRenderer({
        canvas: DOM.canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true, // for screenshots
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight - 60);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ReinhardToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#f0f0f5');

    // Camera
    camera = new THREE.PerspectiveCamera(
        45,
        window.innerWidth / (window.innerHeight - 60),
        0.01,
        1000
    );
    camera.position.set(3, 2, 5);

    // Controls — orbit for 360° rotation
    controls = new OrbitControls(camera, DOM.canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.panSpeed = 1;
    controls.rotateSpeed = 0.8;
    controls.zoomSpeed = 1.2;
    controls.minDistance = 0.1;
    controls.maxDistance = 100;
    controls.autoRotate = state.autoRotate;
    controls.autoRotateSpeed = 1.5;

    // Lighting — setup for faithful Blender color reproduction
    setupLighting();

    // Environment map for PBR reflections
    setupEnvironment();

    // Ground grid
    setupGrid();

    // Start render loop
    animate();
}

function setupLighting() {
    // Ambient light for overall soft illumination
    ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    // Main directional light (simulates sun)
    directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
    directionalLight.position.set(5, 8, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.1;
    directionalLight.shadow.camera.far = 50;
    directionalLight.shadow.camera.left = -10;
    directionalLight.shadow.camera.right = 10;
    directionalLight.shadow.camera.top = 10;
    directionalLight.shadow.camera.bottom = -10;
    directionalLight.shadow.bias = -0.0001;
    scene.add(directionalLight);

    // Fill light (softer, from opposite side)
    fillLight = new THREE.DirectionalLight(0xb4c6fc, 0.5);
    fillLight.position.set(-3, 4, -3);
    scene.add(fillLight);

    // Rim light for edge definition
    rimLight = new THREE.DirectionalLight(0xffeedd, 0.3);
    rimLight.position.set(0, 2, -6);
    scene.add(rimLight);

    // Hemisphere light for natural ambient
    const hemiLight = new THREE.HemisphereLight(0xddeeff, 0x998877, 0.4);
    scene.add(hemiLight);
}

function setupEnvironment() {
    // Generate a procedural environment map for PBR reflections
    // This ensures metallic and glossy materials look correct
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();

    // Create a simple gradient environment
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(50, 32, 32);

    // Gradient material for environment
    const envCanvas = document.createElement('canvas');
    envCanvas.width = 512;
    envCanvas.height = 512;
    const ctx = envCanvas.getContext('2d');

    // Sky gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, '#87CEEB');     // Sky blue
    gradient.addColorStop(0.3, '#B8D4E3');   // Light blue
    gradient.addColorStop(0.5, '#E8E8E8');   // Horizon
    gradient.addColorStop(0.7, '#D4C5B0');   // Warm ground reflection
    gradient.addColorStop(1, '#A89080');      // Ground
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);

    const envTexture = new THREE.CanvasTexture(envCanvas);
    envTexture.mapping = THREE.EquirectangularReflectionMapping;

    const envMat = new THREE.MeshBasicMaterial({
        map: envTexture,
        side: THREE.BackSide
    });
    const envMesh = new THREE.Mesh(envGeo, envMat);
    envScene.add(envMesh);

    envMap = pmremGenerator.fromScene(envScene, 0.04).texture;
    scene.environment = envMap;

    pmremGenerator.dispose();
    envScene.clear();
}

function setupGrid() {
    groundGrid = new THREE.GridHelper(20, 40, 0xccccdd, 0xe0e0e8);
    groundGrid.material.opacity = 0.5;
    groundGrid.material.transparent = true;
    scene.add(groundGrid);

    // Ground plane for shadows
    const groundGeo = new THREE.PlaneGeometry(20, 20);
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.15 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    ground.name = '__ground__';
    scene.add(ground);
}

// ============================================================
// Render Loop
// ============================================================
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}

// ============================================================
// File Loading
// ============================================================
const gltfLoader = new GLTFLoader();

// Draco decoder for compressed meshes
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.162.0/examples/jsm/libs/draco/');
gltfLoader.setDRACOLoader(dracoLoader);

async function loadFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    showLoading();

    try {
        let object;

        switch (ext) {
            case 'glb':
            case 'gltf':
                object = await loadGLTF(file);
                break;
            case 'obj':
                object = await loadOBJ(file);
                break;
            case 'fbx':
                object = await loadFBX(file);
                break;
            default:
                throw new Error(`Formato no soportado: .${ext}`);
        }

        // Store in gallery
        const modelEntry = {
            name: file.name,
            size: file.size,
            file: file,
            object3D: object,
        };
        state.models.push(modelEntry);

        // Display the model
        displayModel(modelEntry);

        // Update gallery
        updateGallery();

        showToast(`"${file.name}" cargado exitosamente`, 'success');
    } catch (error) {
        console.error('Error loading model:', error);
        showToast(`Error al cargar "${file.name}": ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

function loadGLTF(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);

        gltfLoader.load(
            url,
            (gltf) => {
                URL.revokeObjectURL(url);
                const model = gltf.scene;
                // Ensure all materials use correct color space
                model.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                        // Ensure proper encoding of textures for color fidelity
                        if (child.material) {
                            const mats = Array.isArray(child.material) ? child.material : [child.material];
                            mats.forEach(mat => {
                                if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
                                if (mat.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
                                mat.needsUpdate = true;
                            });
                        }
                    }
                });
                resolve(model);
            },
            (progress) => {
                if (progress.total > 0) {
                    const pct = Math.round((progress.loaded / progress.total) * 100);
                    updateProgress(pct);
                }
            },
            (error) => {
                URL.revokeObjectURL(url);
                reject(error);
            }
        );
    });
}

function loadOBJ(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const loader = new OBJLoader();
                const object = loader.parse(e.target.result);
                object.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                        // Give OBJ models a default material if none
                        if (!child.material || child.material.type === 'MeshBasicMaterial') {
                            child.material = new THREE.MeshStandardMaterial({
                                color: 0xcccccc,
                                roughness: 0.5,
                                metalness: 0.1,
                            });
                        }
                    }
                });
                resolve(object);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsText(file);
    });
}

function loadFBX(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const loader = new FBXLoader();

        loader.load(
            url,
            (object) => {
                URL.revokeObjectURL(url);
                object.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                resolve(object);
            },
            (progress) => {
                if (progress.total > 0) {
                    const pct = Math.round((progress.loaded / progress.total) * 100);
                    updateProgress(pct);
                }
            },
            (error) => {
                URL.revokeObjectURL(url);
                reject(error);
            }
        );
    });
}

// ============================================================
// Display Model in Viewport
// ============================================================
function displayModel(modelEntry) {
    // Remove previous model
    if (state.currentModel) {
        const prev = scene.getObjectByName('__loaded_model__');
        if (prev) scene.remove(prev);
    }

    const model = modelEntry.object3D.clone();
    model.name = '__loaded_model__';

    // Auto-center and scale the model
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const targetSize = 4; // fit within 4 units
    const scale = targetSize / maxDim;

    model.scale.multiplyScalar(scale);

    // Recalculate after scaling
    box.setFromObject(model);
    box.getCenter(center);

    model.position.sub(center);
    model.position.y += (size.y * scale) / 2; // sit on ground

    scene.add(model);
    state.currentModel = modelEntry;

    // Update shadow camera
    const shadowSize = Math.max(size.x, size.z) * scale * 1.5;
    directionalLight.shadow.camera.left = -shadowSize;
    directionalLight.shadow.camera.right = shadowSize;
    directionalLight.shadow.camera.top = shadowSize;
    directionalLight.shadow.camera.bottom = -shadowSize;
    directionalLight.shadow.camera.updateProjectionMatrix();

    // Camera framing
    const distance = maxDim * scale * 2.5;
    camera.position.set(distance * 0.8, distance * 0.5, distance * 0.8);
    controls.target.set(0, (size.y * scale) / 2, 0);
    controls.update();

    // Update UI
    updateModelInfo(model, modelEntry.name);

    // Show viewport, hide welcome
    DOM.welcomeScreen.classList.add('hidden');
    DOM.viewportContainer.classList.remove('hidden');

    // Apply current state
    if (state.wireframe) applyWireframe(model, true);
}

function updateModelInfo(model, name) {
    let vertices = 0, faces = 0, materialsSet = new Set();

    model.traverse((child) => {
        if (child.isMesh && child.geometry) {
            const geo = child.geometry;
            vertices += geo.attributes.position ? geo.attributes.position.count : 0;
            faces += geo.index ? geo.index.count / 3 : (geo.attributes.position ? geo.attributes.position.count / 3 : 0);

            if (child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                mats.forEach(m => materialsSet.add(m.uuid));
            }
        }
    });

    DOM.modelName.textContent = name.replace(/\.[^.]+$/, '');
    DOM.statVertices.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="3"/></svg> ${formatNumber(vertices)} vértices`;
    DOM.statFaces.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5"/></svg> ${formatNumber(Math.round(faces))} caras`;
    DOM.statMaterials.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/><circle cx="8.5" cy="15.5" r="2.5"/></svg> ${materialsSet.size} materiales`;
}

// ============================================================
// Gallery Management
// ============================================================
function updateGallery() {
    if (state.models.length === 0) {
        DOM.modelGallery.classList.add('hidden');
        return;
    }

    DOM.modelGallery.classList.remove('hidden');
    DOM.galleryGrid.innerHTML = '';

    state.models.forEach((entry, index) => {
        const card = document.createElement('div');
        card.className = 'gallery-card';
        card.innerHTML = `
            <button class="gallery-card-remove" data-index="${index}" title="Eliminar">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
            </button>
            <div class="gallery-card-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                    <line x1="12" y1="22.08" x2="12" y2="12"/>
                </svg>
            </div>
            <span class="gallery-card-name">${entry.name}</span>
            <span class="gallery-card-size">${formatFileSize(entry.size)}</span>
        `;

        card.addEventListener('click', (e) => {
            if (e.target.closest('.gallery-card-remove')) return;
            displayModel(entry);
        });

        const removeBtn = card.querySelector('.gallery-card-remove');
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            state.models.splice(index, 1);
            updateGallery();
            if (state.models.length === 0) {
                DOM.modelGallery.classList.add('hidden');
            }
        });

        DOM.galleryGrid.appendChild(card);
    });
}

// ============================================================
// Control Handlers
// ============================================================

// Auto Rotate
DOM.btnAutoRotate.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    controls.autoRotate = state.autoRotate;
    DOM.btnAutoRotate.classList.toggle('active', state.autoRotate);
});

// Reset Camera
DOM.btnResetCamera.addEventListener('click', () => {
    if (!state.currentModel) return;

    const model = scene.getObjectByName('__loaded_model__');
    if (!model) return;

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const distance = maxDim * 2.5;

    // Smooth camera reset
    const targetPos = new THREE.Vector3(distance * 0.8, distance * 0.5, distance * 0.8);
    animateCamera(targetPos, center);
});

function animateCamera(targetPosition, targetLookAt) {
    const startPos = camera.position.clone();
    const startTarget = controls.target.clone();
    const duration = 600;
    const startTime = performance.now();

    function update() {
        const elapsed = performance.now() - startTime;
        const t = Math.min(elapsed / duration, 1);
        // Ease out cubic
        const ease = 1 - Math.pow(1 - t, 3);

        camera.position.lerpVectors(startPos, targetPosition, ease);
        controls.target.lerpVectors(startTarget, targetLookAt, ease);
        controls.update();

        if (t < 1) requestAnimationFrame(update);
    }
    update();
}

// Wireframe
DOM.btnWireframe.addEventListener('click', () => {
    state.wireframe = !state.wireframe;
    DOM.btnWireframe.classList.toggle('active', state.wireframe);

    const model = scene.getObjectByName('__loaded_model__');
    if (model) applyWireframe(model, state.wireframe);
});

function applyWireframe(model, enabled) {
    model.traverse((child) => {
        if (child.isMesh && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(mat => {
                mat.wireframe = enabled;
            });
        }
    });
}

// Grid
DOM.btnGrid.addEventListener('click', () => {
    state.showGrid = !state.showGrid;
    DOM.btnGrid.classList.toggle('active', state.showGrid);
    groundGrid.visible = state.showGrid;
    const ground = scene.getObjectByName('__ground__');
    if (ground) ground.visible = state.showGrid;
});

// Screenshot
DOM.btnScreenshot.addEventListener('click', () => {
    renderer.render(scene, camera); // ensure latest frame
    const dataURL = renderer.domElement.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `${state.currentModel?.name?.replace(/\.[^.]+$/, '') || 'modelo'}_screenshot.png`;
    link.href = dataURL;
    link.click();
    showToast('Captura guardada', 'success');
});

// Back to Gallery
DOM.btnBackGallery.addEventListener('click', () => {
    DOM.viewportContainer.classList.add('hidden');
    DOM.welcomeScreen.classList.remove('hidden');
});

// Fullscreen
DOM.btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
});

// ============================================================
// Lighting Controls
// ============================================================
DOM.btnToggleLighting.addEventListener('click', () => {
    DOM.lightingControls.classList.toggle('hidden');
});

// Close lighting panel when clicking outside
document.addEventListener('click', (e) => {
    if (!DOM.lightingControls.classList.contains('hidden') &&
        !e.target.closest('.lighting-panel')) {
        DOM.lightingControls.classList.add('hidden');
    }
});

DOM.ambientIntensity.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    ambientLight.intensity = val;
    DOM.ambientValue.textContent = val.toFixed(1);
});

DOM.directionalIntensity.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    directionalLight.intensity = val;
    DOM.directionalValue.textContent = val.toFixed(1);
});

DOM.envIntensity.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    scene.environmentIntensity = val;
    DOM.envValue.textContent = val.toFixed(1);
});

DOM.bgColor.addEventListener('input', (e) => {
    scene.background = new THREE.Color(e.target.value);
});

DOM.toneMapping.addEventListener('change', (e) => {
    const mappings = {
        0: THREE.NoToneMapping,
        1: THREE.LinearToneMapping,
        2: THREE.ReinhardToneMapping,
        3: THREE.CineonToneMapping,
        4: THREE.ACESFilmicToneMapping,
        6: THREE.AgXToneMapping,
    };
    renderer.toneMapping = mappings[e.target.value] || THREE.NoToneMapping;
    // Force material updates
    scene.traverse((child) => {
        if (child.isMesh && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(m => m.needsUpdate = true);
        }
    });
});

DOM.exposure.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    renderer.toneMappingExposure = val;
    DOM.exposureValue.textContent = val.toFixed(2);
});

// ============================================================
// File Input / Drag & Drop
// ============================================================
DOM.btnUpload.addEventListener('click', () => DOM.fileInput.click());
DOM.btnBrowse.addEventListener('click', () => DOM.fileInput.click());

DOM.fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    files.forEach(f => loadFile(f));
    e.target.value = ''; // reset
});

// Drag & Drop
const dropTargets = [DOM.dropZone, document.body];

document.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    DOM.dropZone.classList.add('drag-over');
});

document.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.relatedTarget || e.relatedTarget === document.documentElement) {
        DOM.dropZone.classList.remove('drag-over');
    }
});

document.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    DOM.dropZone.classList.remove('drag-over');

    const files = Array.from(e.dataTransfer.files).filter(f => {
        const ext = f.name.split('.').pop().toLowerCase();
        return ['glb', 'gltf', 'obj', 'fbx'].includes(ext);
    });

    if (files.length === 0) {
        showToast('Formato no soportado. Usa .GLB, .GLTF, .OBJ o .FBX', 'error');
        return;
    }

    files.forEach(f => loadFile(f));
});

// Click drop zone to browse
DOM.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('.btn-secondary') || e.target.closest('.export-tip')) return;
    DOM.fileInput.click();
});

// ============================================================
// Window Resize
// ============================================================
window.addEventListener('resize', () => {
    if (!renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight - 60;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
});

// ============================================================
// Utility Functions
// ============================================================
function showLoading() {
    DOM.loadingOverlay.classList.remove('hidden');
    updateProgress(0);
}

function hideLoading() {
    DOM.loadingOverlay.classList.add('hidden');
}

function updateProgress(pct) {
    DOM.progressBar.style.width = pct + '%';
    DOM.progressText.textContent = pct + '%';
}

function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

function formatFileSize(bytes) {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return bytes + ' B';
}

// Toast notification system
let toastContainer;
function showToast(message, type = 'info') {
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.className = 'toast-container';
        document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = {
        success: '✓',
        error: '✗',
        info: 'ℹ',
    };

    toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span><span>${message}</span>`;
    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-exit');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// ============================================================
// Auto-load Default Model
// ============================================================
const DEFAULT_MODEL = 'casaRami.glb'; // ← Cambia aquí el nombre si usas otro archivo

async function loadDefaultModel() {
    showLoading();
    try {
        const object = await new Promise((resolve, reject) => {
            gltfLoader.load(
                DEFAULT_MODEL,
                (gltf) => {
                    const model = gltf.scene;
                    model.traverse((child) => {
                        if (child.isMesh) {
                            child.castShadow = true;
                            child.receiveShadow = true;
                            if (child.material) {
                                const mats = Array.isArray(child.material) ? child.material : [child.material];
                                mats.forEach(mat => {
                                    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
                                    if (mat.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
                                    mat.needsUpdate = true;
                                });
                            }
                        }
                    });
                    resolve(model);
                },
                (progress) => {
                    if (progress.total > 0) {
                        const pct = Math.round((progress.loaded / progress.total) * 100);
                        updateProgress(pct);
                    }
                },
                (error) => reject(error)
            );
        });

        const modelEntry = {
            name: DEFAULT_MODEL,
            size: 0,
            file: null,
            object3D: object,
        };
        state.models.push(modelEntry);
        displayModel(modelEntry);
        updateGallery();
        showToast(`Modelo "${DEFAULT_MODEL}" cargado automáticamente`, 'success');
    } catch (error) {
        console.error('Error al cargar modelo por defecto:', error);
        showToast('No se pudo cargar el modelo por defecto. Carga uno manualmente.', 'error');
        if (window.__showFatalError) {
            window.__showFatalError('ERROR CARGANDO MODELO: ' + (error && error.message ? error.message : String(error)));
        }
    } finally {
        hideLoading();
    }
}

// ============================================================
// Initialize
// ============================================================
try {
    initThreeJS();
    loadDefaultModel();
    console.log('🎨 3D Viewer initialized successfully');
} catch (err) {
    console.error('Fallo critico al iniciar:', err);
    if (window.__showFatalError) {
        window.__showFatalError('FALLO AL INICIAR: ' + (err && err.message ? err.message : String(err)) + (err && err.stack ? '\n' + err.stack : ''));
    }
}
