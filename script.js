/* global Lenis, gsap, ScrollTrigger, THREE */

// --- Lenis Smooth Scroll ---
const lenis = new Lenis({
    duration: 1.5,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), 
    smooth: true,
});

lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time)=>{ lenis.raf(time * 1000); });
gsap.ticker.lagSmoothing(0);

let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

// --- Three.js Cinematic Scene ---
const canvas = document.querySelector('#webgl-canvas');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x050505, 0.008); // Reduced fog for better visibility at distance

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 1000);
const cameraGroup = new THREE.Group();
cameraGroup.add(camera);
scene.add(cameraGroup);
cameraGroup.position.set(0, 0, 25);

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); // Enabled antialias for gold lines
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0; // Slightly brighter

// Post-Processing
const composer = new THREE.EffectComposer(renderer);
composer.addPass(new THREE.RenderPass(scene, camera));
const bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.2, 0.4, 0.85);
composer.addPass(bloomPass);


// --- The Obsidian Mars Shader ---
const marsGroup = new THREE.Group();

const marsMaterial = new THREE.ShaderMaterial({
    uniforms: {
        uTime: { value: 0 },
        uSunDirection: { value: new THREE.Vector3(-1, 0.5, 1).normalize() },
        uTerraformProgress: { value: 0 },
        colorBase: { value: new THREE.Color('#c0643d') },
        colorDark: { value: new THREE.Color('#1a1515') },
        colorDust: { value: new THREE.Color('#e27b58') },
        colorCap: { value: new THREE.Color('#f8fafc') },
        colorGold: { value: new THREE.Color('#f59e0b') }
    },
    vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vPosition;
        
        vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
        vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
        
        float snoise(vec3 v) {
            const vec2 C = vec2(1.0/6.0, 1.0/3.0);
            const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
            vec3 i = floor(v + dot(v, C.yyy));
            vec3 x0 = v - i + dot(i, C.xxx);
            vec3 g = step(x0.yzx, x0.xyz);
            vec3 l = 1.0 - g;
            vec3 i1 = min(g.xyz, l.zxy);
            vec3 i2 = max(g.xyz, l.zxy);
            vec3 x1 = x0 - i1 + C.xxx;
            vec3 x2 = x0 - i2 + C.yyy;
            vec3 x3 = x0 - D.yyy;
            i = mod289(i);
            vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
            float n_ = 0.142857142857;
            vec3 ns = n_ * D.wyz - D.xzx;
            vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
            vec4 x_ = floor(j * ns.z);
            vec4 y_ = floor(j - 7.0 * x_);
            vec4 x = x_ * ns.x + ns.yyyy;
            vec4 y = y_ * ns.x + ns.yyyy;
            vec4 h = 1.0 - abs(x) - abs(y);
            vec4 b0 = vec4(x.xy, y.xy);
            vec4 b1 = vec4(x.zw, y.zw);
            vec4 s0 = floor(b0)*2.0 + 1.0;
            vec4 s1 = floor(b1)*2.0 + 1.0;
            vec4 sh = -step(h, vec4(0.0));
            vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
            vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
            vec3 p0 = vec3(a0.xy, h.x);
            vec3 p1 = vec3(a0.zw, h.y);
            vec3 p2 = vec3(a1.xy, h.z);
            vec3 p3 = vec3(a1.zw, h.w);
            vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
            p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
            vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
            m = m * m;
            return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
        }

        float fbm(vec3 p) {
            float v = 0.0; float a = 0.5;
            for (int i = 0; i < 5; i++) {
                v += a * snoise(p);
                p *= 2.0; a *= 0.5;
            }
            return v;
        }

        void main() {
            vUv = uv;
            vNormal = normal;
            float n = fbm(position * 1.5);
            vec3 displaced = position + normal * (n * 0.12);
            vPosition = displaced;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
    `,
    fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vPosition;
        uniform vec3 uSunDirection;
        uniform float uTerraformProgress;
        uniform vec3 colorBase;
        uniform vec3 colorDark;
        uniform vec3 colorDust;
        uniform vec3 colorCap;
        uniform vec3 colorGold;

        vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
        float snoise(vec3 v) {
            const vec2 C = vec2(1.0/6.0, 1.0/3.0);
            const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
            vec3 i = floor(v + dot(v, C.yyy));
            vec3 x0 = v - i + dot(i, C.xxx);
            vec3 g = step(x0.yzx, x0.xyz);
            vec3 l = 1.0 - g;
            vec3 i1 = min(g.xyz, l.zxy);
            vec3 i2 = max(g.xyz, l.zxy);
            vec3 x1 = x0 - i1 + C.xxx;
            vec3 x2 = x0 - i2 + C.yyy;
            vec3 x3 = x0 - D.yyy;
            i = mod289(i);
            vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
            float n_ = 0.142857142857;
            vec3 ns = n_ * D.wyz - D.xzx;
            vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
            vec4 x_ = floor(j * ns.z);
            vec4 y_ = floor(j - 7.0 * x_);
            vec4 x = x_ * ns.x + ns.yyyy;
            vec4 y = y_ * ns.x + ns.yyyy;
            vec4 h = 1.0 - abs(x) - abs(y);
            vec4 b0 = vec4(x.xy, y.xy);
            vec4 b1 = vec4(x.zw, y.zw);
            vec4 s0 = floor(b0)*2.0 + 1.0;
            vec4 s1 = floor(b1)*2.0 + 1.0;
            vec4 sh = -step(h, vec4(0.0));
            vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
            vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
            vec3 p0 = vec3(a0.xy, h.x);
            vec3 p1 = vec3(a0.zw, h.y);
            vec3 p2 = vec3(a1.xy, h.z);
            vec3 p3 = vec3(a1.zw, h.w);
            float m = max(0.6 - dot(x0,x0), 0.0);
            float m1 = max(0.6 - dot(x1,x1), 0.0);
            float m2 = max(0.6 - dot(x2,x2), 0.0);
            float m3 = max(0.6 - dot(x3,x3), 0.0);
            return 42.0 * (m*m*m*m*dot(p0,x0) + m1*m1*m1*m1*dot(p1,x1) + m2*m2*m2*m2*dot(p2,x2) + m3*m3*m3*m3*dot(p3,x3));
        }

        void main() {
            float n = snoise(vPosition * 1.2);
            vec3 color = mix(colorBase, colorDark, smoothstep(0.0, 0.5, n));
            
            float diff = max(dot(normalize(vNormal), normalize(uSunDirection)), 0.0);
            float night = smoothstep(0.2, -0.3, dot(normalize(vNormal), normalize(uSunDirection)));
            
            // Gold Colony Grids (Night Side)
            float grid = smoothstep(0.5, 0.51, fract(vPosition.x * 6.0)) + smoothstep(0.5, 0.51, fract(vPosition.z * 6.0));
            vec3 colony = colorGold * grid * night * 3.0;
            
            vec3 viewDir = normalize(cameraPosition - vPosition);
            float rim = pow(1.0 - max(dot(viewDir, normalize(vNormal)), 0.0), 6.0);
            
            vec3 final = color * (diff * 0.9 + 0.1) + colony + colorGold * rim * diff * 0.3;
            gl_FragColor = vec4(final, 1.0);
        }
    `
});

const mars = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 128), marsMaterial);
marsGroup.add(mars);

// Minimalist Atmosphere Shell
const atmosGeo = new THREE.IcosahedronGeometry(3.15, 64);
const atmosMat = new THREE.ShaderMaterial({
    uniforms: {
        uSunDirection: marsMaterial.uniforms.uSunDirection,
        colorGold: marsMaterial.uniforms.colorGold
    },
    vertexShader: `
        varying vec3 vNormal;
        void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        varying vec3 vNormal;
        uniform vec3 uSunDirection;
        uniform vec3 colorGold;
        void main() {
            float intensity = pow(0.6 - dot(vNormal, vec3(0,0,1)), 6.0);
            float light = max(dot(vNormal, normalize(uSunDirection)), 0.0);
            gl_FragColor = vec4(colorGold * light, intensity * light * 0.3);
        }
    `,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending
});
marsGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

scene.add(marsGroup);

// --- Fluid Cinematic Travel ---
gsap.registerPlugin(ScrollTrigger);

// Hero: Mars sits on the right; first scroll segment eases it to center (world x = 0)
marsGroup.scale.set(1.4, 1.4, 1.4);
marsGroup.position.set(12.5, 0, 0);

const journeyTl = gsap.timeline({
    scrollTrigger: {
        trigger: "#smooth-content",
        start: "top top",
        end: "bottom bottom",
        scrub: 1.5
    }
});

// Chapter 1 -> 2: Descent (planet drifts from right → center across early scroll)
journeyTl.to(cameraGroup.position, { z: 12, x: 1, ease: "power2.inOut" }, 0)
         .to(marsGroup.position, { x: 0, y: 0, duration: 2.4, ease: "power2.inOut" }, 0);

// Chapter 2 -> 3: Landing Detail
journeyTl.to(cameraGroup.position, { z: 5.5, x: -1.5, y: -0.5, ease: "power3.inOut" }, 1)
         .to(marsGroup.rotation, { y: Math.PI * 0.6, ease: "none" }, 1);

// Chapter 3 -> 4: Surface Flight & Terraforming
journeyTl.to(cameraGroup.position, { z: 4.5, x: 1.2, y: 0.3, ease: "power2.inOut" }, 2)
         .to(marsGroup.rotation, { y: Math.PI * 1.2, ease: "none" }, 2)
         .to(marsMaterial.uniforms.uTerraformProgress, { value: 0.5, ease: "power1.inOut" }, 2);

// Chapter 4 -> 5: Planetary Reveal (The Inheritance)
journeyTl.to(cameraGroup.position, { z: 28, x: 0, y: 0, ease: "expo.inOut" }, 3)
         .to(marsGroup.position, { x: 0, y: 0, ease: "expo.inOut" }, 3)
         .to(marsMaterial.uniforms.uTerraformProgress, { value: 1.0, ease: "power2.inOut" }, 3)
         .to(bloomPass, { strength: 4.5, radius: 1.2 }, 3);


// --- UI Reveal Animation ---
document.querySelectorAll('.chapter').forEach(chapter => {
    gsap.to(chapter.querySelectorAll('.stagger'), {
        opacity: 1, y: 0, duration: 1.5, stagger: 0.15, ease: "power4.out",
        scrollTrigger: {
            trigger: chapter, start: "top 75%", toggleActions: "play none none reverse"
        }
    });
});

// --- Animation Loop ---
const clock = new THREE.Clock();
const tick = () => {
    const time = clock.getElapsedTime();
    marsMaterial.uniforms.uTime.value = time;
    marsGroup.rotation.y += 0.0002;
    
    // Parallax (Applied to camera inside cameraGroup to avoid GSAP conflict)
    const px = (mouseX / window.innerWidth - 0.5) * 2;
    const py = (mouseY / window.innerHeight - 0.5) * 2;
    camera.position.x += (px * 0.4 - camera.position.x) * 0.05;
    camera.position.y += (-py * 0.4 - camera.position.y) * 0.05;
    camera.lookAt(marsGroup.position);

    composer.render();
    window.requestAnimationFrame(tick);
};
tick();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});
