/*
 * Textured voxel tower with a very low polygon count.
 * The exterior detail (Minecraft block textures, windows, braces) is baked into
 * one texture, so the mesh itself only needs a few large faces.
 *
 * Based on 06_parse_obj_mtl.ts
 */

'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, V3, type Mat4, type Vec3 } from '../libs/3d-lib';
import { Scene } from '../libs/scene.js';
import { Object3D } from '../libs/object3d.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { ObjLoader, type ObjArrays } from '../libs/obj_loader.js';

// Shaders that draw the baked texture as is
import vsGLSL from '../assets/shaders/vs_color_texture.glsl?raw';
import fsGLSL from '../assets/shaders/fs_baked.glsl?raw';

import towerString from './../assets/models/CYBERPUNK_BAKED.obj?raw';

class TowerScene extends Scene {
    settings = {
        // Speed in degrees per second (0 = still, for inspecting the textures)
        rotationSpeed: { x: 0, y: 0, z: 0 },
    };

    // Duration of the animation in milliseconds
    duration: number = 1000;

    tower: Object3D;

    constructor(gl: WebGL2RenderingContext) {
        super(gl, vsGLSL, fsGLSL);

        this.camera = new Camera3D(
            0,              // ID
            15,             // Distance to target
            0,              // Azimut
            0,              // Elevation
            [0, 0, 10],     // Position
            [0, 0, 0]);     // Target
        this.camera.setupControls();
        this.setupMouseControls(gl.canvas as HTMLCanvasElement);

        // The colors all come from the texture, so there is no MTL file
        const loader = new ObjLoader();
        const objArrays: ObjArrays = loader.loadObj(towerString);
        this.tower = this.addObject('tower', objArrays, [0.8, 0.0, 0.8, 1.0]);
        // The model is 10 units tall with its base at y = 0
        this.tower.transforms.t.y = -5;

        // Baked texture: the facade detail of the original model, painted
        // onto the few large faces of the simplified mesh
        this.tower.texture = twgl.createTexture(gl, {
            min: gl.NEAREST,
            mag: gl.NEAREST,
            flipY: true,
            src: './../assets/textures/cyberpunk_baked.png'
        });
    }

    // Closest and farthest the camera can be from the model, for inspection.
    // (The Camera3D.zoom method stops at 10, which is too far to see textures.)
    static readonly MIN_DISTANCE = 1.5;
    static readonly MAX_DISTANCE = 60;

    // Mouse wheel to zoom, left drag to orbit, right drag (or shift + drag) to pan
    setupMouseControls(canvas: HTMLCanvasElement): void {
        const camera = this.camera;
        let dragging = false;
        let panning = false;
        let lastX = 0;
        let lastY = 0;

        canvas.addEventListener('wheel', (e: WheelEvent) => {
            e.preventDefault();
            // Zoom in proportion to the current distance, so it feels even
            const factor = Math.exp(e.deltaY * 0.001);
            camera.distance = Math.max(TowerScene.MIN_DISTANCE,
                Math.min(TowerScene.MAX_DISTANCE, camera.distance * factor));
        }, { passive: false });

        canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        canvas.addEventListener('mousedown', (e: MouseEvent) => {
            dragging = true;
            panning = e.button === 2 || e.shiftKey;
            lastX = e.clientX;
            lastY = e.clientY;
        });
        window.addEventListener('mouseup', () => { dragging = false; });
        window.addEventListener('mousemove', (e: MouseEvent) => {
            if (!dragging) return;
            const dx = e.clientX - lastX;
            const dy = e.clientY - lastY;
            lastX = e.clientX;
            lastY = e.clientY;
            if (panning) {
                // Pan more slowly when close to the model
                const scale = 0.04 * camera.distance / 15;
                camera.pan(dx * scale, dy * scale);
            } else {
                camera.rotate(-dx * 0.25, dy * 0.25);
            }
        });
    }

    drawObject(object: Object3D, viewProjectionMatrix: Mat4): void {
        const { gl, programInfo } = this;

        const v3_tra: Vec3 = object.posArray;
        const v3_sca: Vec3 = object.scaArray;

        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        const rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y);
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        twgl.setUniforms(programInfo, {
            u_worldViewProjection: wvpMat,
            u_texture: object.texture,
        });
        gl.bindVertexArray(object.vao);
        twgl.drawBufferInfo(gl, object.bufferInfo);
    }

    render(deltaTime: number): void {
        const { gl, programInfo } = this;

        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        gl.useProgram(programInfo.program);

        const fract = deltaTime / this.duration;
        const object = this.tower;
        object.transforms.rd.x = (object.transforms.rd.x + this.settings.rotationSpeed.x * fract) % 360;
        object.transforms.rd.y = (object.transforms.rd.y + this.settings.rotationSpeed.y * fract) % 360;
        object.transforms.rd.z = (object.transforms.rd.z + this.settings.rotationSpeed.z * fract) % 360;
        object.transforms.rr.x = object.transforms.rd.x * Math.PI / 180;
        object.transforms.rr.y = object.transforms.rd.y * Math.PI / 180;
        object.transforms.rr.z = object.transforms.rd.z * Math.PI / 180;
        this.drawObject(object, viewProjectionMatrix);
    }

    setupUI() {
        const gui = new GUI();

        const camFolder = gui.addFolder('Camera:')
        camFolder.add(this.camera, 'distance', TowerScene.MIN_DISTANCE, TowerScene.MAX_DISTANCE)
            .name('zoom (distance)')
            .listen()
        camFolder.add({ reset: () => {
            this.camera.distance = 15;
            this.camera.azimuth = 0;
            this.camera.elevation = 0;
            this.camera.panOffset = [0, 0, 0];
        } }, 'reset').name('reset view')

        const animFolder = gui.addFolder('Animation:')
        animFolder.add(this.settings.rotationSpeed, 'x', 0, 360).decimals(2)
        animFolder.add(this.settings.rotationSpeed, 'y', 0, 360).decimals(2)
        animFolder.add(this.settings.rotationSpeed, 'z', 0, 360).decimals(2)
    }
}

function main(): void {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2');
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new TowerScene(gl);
    scene.setupUI();
    scene.draw(0);
}

main()
