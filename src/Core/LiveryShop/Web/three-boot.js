import * as THREE from 'three';
import { GLTFLoader } from './three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from './three/addons/lights/RectAreaLightUniformsLib.js';

THREE.ColorManagement.enabled = false;
window.THREE = { ...THREE, GLTFLoader, RectAreaLightUniformsLib };
