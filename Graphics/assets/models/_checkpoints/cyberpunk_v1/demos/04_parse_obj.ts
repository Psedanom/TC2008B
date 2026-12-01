/*
 * Reading models in OBJ format and displaying them in WebGL.
 * Using twgl for boilerplate functions.
 * The twgl and lil-gui libraries are installed with npm.
 *
 * Gilberto Echeverria
 * 2026-07-24
 */


'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, V3, type Mat4, type Vec3 } from '../libs/3d-lib';
import { Scene } from '../libs/scene.js';
import { Object3D } from '../libs/object3d.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { ObjLoader, type ObjArrays } from '../libs/obj_loader.js';

// Define the shader code, using GLSL 3.00
import vsGLSL from '../assets/shaders/vs_color_texture.glsl?raw';
import fsGLSL from '../assets/shaders/fs_color_texture.glsl?raw';

// Read the whole input file as a string
// https://vitejs.dev/guide/assets.html#importing-asset-as-string

class ObjLoadScene extends Scene {
    // Variable for the scene settings
    settings = {
        // Speed in degrees
        rotationSpeed: {
            x: 0,
            y: 30,
            z: 0,
        },
        //repeat: {
        //    rows: 5,
        //    cols: 5,
        //},
        currentModel: 'teapot',
    };

    // Dictionary of lazy loaders for the OBJ files. Each file is only
    // fetched and parsed when the model is first selected.
    // https://vitejs.dev/guide/assets.html#importing-asset-as-string
    objLoaders: Record<string, () => Promise<{ default: string }>> = {
        'cube': () => import('./../assets/models/cube_normals.obj?raw'),
        'teddy': () => import('./../assets/models/teddy_normals_uv.obj?raw'),
        'triceratops': () => import('./../assets/models/triceratops_normals_uv.obj?raw'),
        'teapot': () => import('./../assets/models/utah_teapot_uv.obj?raw'),
        'wheel': () => import('./../assets/models/wheel.obj?raw'),
        'venus': () => import('./../assets/models/venus_normals_uv.obj?raw'),
        'horse': () => import('./../assets/models/horse_normals_uv.obj?raw'),
        'sphere_smooth': () => import('../assets/models/sphere_smooth.obj?raw'),
        'pillager': () => import('../assets/models/pillager.obj?raw'),
        'tower': () => import('../assets/models/tower.obj?raw'),
    };

    // Duration of the animation in milliseconds
    duration: number = 1000;

    currentObject!: Object3D;

    constructor(gl: WebGL2RenderingContext) {
        super(gl, vsGLSL, fsGLSL);
        //
        // Configure the camera for this scene
        this.camera = new Camera3D(
            0,              // ID
            15,             // Distance to target
            0,              // Azimut
            0,              // Elevation
            [0, 0, 10],     // Position
            [0, 0, 0]);     // Target
        // Make the camera respond to keyboard events
        this.camera.setupControls();
        this.setupMouseControls(gl.canvas as HTMLCanvasElement);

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
            camera.distance = Math.max(ObjLoadScene.MIN_DISTANCE,
                Math.min(ObjLoadScene.MAX_DISTANCE, camera.distance * factor));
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

    // Load, parse and register a model the first time it is needed
    async loadModel(name: string): Promise<void> {
        if (!this.allObjects.has(name)) await this.createModel(name);
        this.currentObject = this.getObject(name);
    }

    private async createModel(name: string): Promise<void> {
        const { gl } = this;

        const objString = (await this.objLoaders[name]()).default;
        const loader = new ObjLoader();
        const objArrays: ObjArrays = loader.loadObj(objString);
        const object = this.addObject(name, objArrays, [0.8, 0.0, 0.8, 1.0]);

        // Get a texture ready to be drawn on the object
        try {
            object.texture = twgl.createTexture(gl, {
                min: gl.NEAREST,
                mag: gl.NEAREST,
                // Invert the Y axis of the texture
                flipY: true,
                src: './../assets/textures/texture.png'
            });
        } catch (error) {
            console.log(error)
        }
    }

    drawObject(object: Object3D, viewProjectionMatrix: Mat4): void {
        // Get the WebGL context and program info
        const { gl, programInfo } = this;

        // Prepare the vector for translation and scale
        let v3_tra: Vec3 = object.posArray;
        let v3_sca: Vec3 = object.scaArray;

        // Create the individual transform matrices
        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        const rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y);
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        // Create the composite matrix with all transformations
        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        //object.matrix = transforms;

        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        let uniforms = {
            u_worldViewProjection: wvpMat,
            u_texture: object.texture
        }

        twgl.setUniforms(programInfo, uniforms);
        gl.bindVertexArray(object.vao);
        twgl.drawBufferInfo(gl, object.bufferInfo);
        //twgl.drawBufferInfo(gl, object.bufferInfo, gl.LINES);
    }

    // Function to do the actual display of the objects
    render(deltaTime: number): void {
        const { gl, programInfo } = this;

        // Clear the canvas
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        // Check for camera keys and update the camera position
        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        gl.useProgram(programInfo.program);


        const fract = deltaTime / this.duration;

        // Transform and draw the current object
        // Skip drawing while the model is still being loaded
        if (!this.allObjects.has(this.settings.currentModel)) return;
        const object = this.getObject(this.settings.currentModel);
        object.transforms.rd.x = (object.transforms.rd.x + this.settings.rotationSpeed.x * fract) % 360;
        object.transforms.rd.y = (object.transforms.rd.y + this.settings.rotationSpeed.y * fract) % 360;
        object.transforms.rd.z = (object.transforms.rd.z + this.settings.rotationSpeed.z * fract) % 360;
        object.transforms.rr.x = object.transforms.rd.x * Math.PI / 180;
        object.transforms.rr.y = object.transforms.rd.y * Math.PI / 180;
        object.transforms.rr.z = object.transforms.rd.z * Math.PI / 180;
        this.drawObject(object, viewProjectionMatrix);
    }

    // Setup UI controls to transform the object
    setupUI() {

        const gui = new GUI();

        // Selector for the model to be displayed
        gui.add(this.settings, 'currentModel', Object.keys(this.objLoaders))
            .onChange( async (value: string) => {
                await this.loadModel(value);
            });

        const camFolder = gui.addFolder('Camera:')
        camFolder.add(this.camera, 'distance', ObjLoadScene.MIN_DISTANCE, ObjLoadScene.MAX_DISTANCE)
            .name('zoom (distance)')
            .listen()
        camFolder.add({ reset: () => {
            this.camera.distance = 15;
            this.camera.azimuth = 0;
            this.camera.elevation = 0;
            this.camera.panOffset = [0, 0, 0];
        } }, 'reset').name('reset view')

        // Create the UI elements for each value
        //const traFolder = gui.addFolder('Translation:')
        //traFolder.add( this.currentObject.transforms.t, 'x', -5, 5)
        //traFolder.add( this.currentObject.transforms.t, 'y', -5, 5)
        //traFolder.add( this.currentObject.transforms.t, 'z', -5, 5)

        const rotFolder = gui.addFolder('Rotation:')
        rotFolder.add( this.currentObject.transforms.rd, 'x', -360, 360)
            .decimals(2)
            .onChange( (value: number) => {
                this.currentObject.transforms.rr.x = value * Math.PI / 180.0;
            });
        rotFolder.add( this.currentObject.transforms.rd, 'y', -360, 360)
            .decimals(2)
            .onChange( (value: number) => {
                this.currentObject.transforms.rr.y = value * Math.PI / 180.0;
            });
        rotFolder.add( this.currentObject.transforms.rd, 'z', -360, 360)
            .decimals(2)
            .onChange( (value: number) => {
                this.currentObject.transforms.rr.z = value * Math.PI / 180.0;
            });

        const scaFolder = gui.addFolder('Scale:')
        scaFolder.add( this.currentObject.transforms, 's_all', -5, 5)
            .onChange( (value: number) => {
                this.currentObject.transforms.s.x = value;
                this.currentObject.transforms.s.y = value;
                this.currentObject.transforms.s.z = value;
            })
        scaFolder.add( this.currentObject.transforms.s, 'x', -5, 5)
            .listen()
        scaFolder.add( this.currentObject.transforms.s, 'y', -5, 5)
            .listen()
        scaFolder.add( this.currentObject.transforms.s, 'z', -5, 5)
            .listen()

        const animFolder = gui.addFolder('Animation:')
        animFolder.add( this.settings.rotationSpeed, 'x', 0, 360).decimals(2)
        animFolder.add( this.settings.rotationSpeed, 'y', 0, 360).decimals(2)
        animFolder.add( this.settings.rotationSpeed, 'z', 0, 360).decimals(2)
    }
}

/*
 * Main function to initialize the WebGL context, create the scene, and set up the UI.
 */
async function main(): Promise<void> {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2');
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new ObjLoadScene(gl);
    await scene.loadModel(scene.settings.currentModel);
    scene.setupUI();
    scene.draw(0);
}

main()
