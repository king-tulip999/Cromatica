import * as THREE from 'three';
import { GLTFLoader } from './three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from './three/addons/loaders/KTX2Loader.js';
import { RectAreaLightUniformsLib } from './three/addons/lights/RectAreaLightUniformsLib.js';

THREE.ColorManagement.enabled = false;
window.THREE = { ...THREE, GLTFLoader, KTX2Loader, RectAreaLightUniformsLib };
