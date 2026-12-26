// QUARTZ LAB — WebXR, Mobile VR Box Stereoscopic Split-Screen & Virtual Hands System
import * as THREE from 'three';

export class VRSystem {
  constructor(renderer, scene, camera, controls, onNotice) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.onNotice = onNotice;

    this.mode = 'none'; // 'none' | 'webxr' | 'mobile_stereo'
    this.xrSession = null;
    this.ipd = 0.064;
    this.separation = 0.0;
    this.fov = 78;
    this.headTrack = true;
    this.vignette = true;

    // Virtual stereo cameras
    this.leftCam = new THREE.PerspectiveCamera();
    this.rightCam = new THREE.PerspectiveCamera();

    // Virtual head orientation quaternion
    this.hasGyro = false;
    this.deviceEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.baseYaw = 0;

    // Joystick movement state
    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };

    // Virtual 3D Hands attached in front of camera inside VR
    this.handsGroup = this.buildVirtualHands();
    this.handsGroup.visible = false;
    this.scene.add(this.handsGroup);

    this.isGrabbing = false;
    this.pointerRayDir = new THREE.Vector2(0, 0);
    this.virtualRayOrigin = new THREE.Vector3();
    this.virtualRayDir = new THREE.Vector3(0, 0, -1);

    this._onDeviceOrientation = (e) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      this.hasGyro = true;
      const alpha = THREE.MathUtils.degToRad(e.alpha);
      const beta = THREE.MathUtils.degToRad(e.beta);
      const gamma = THREE.MathUtils.degToRad(e.gamma);
      // Landscape VR Box friendly orientation mapping
      const orient = (screen.orientation?.angle || window.orientation || 0);
      const orientRad = THREE.MathUtils.degToRad(orient);
      this.deviceEuler.set(beta - Math.PI / 2, alpha - orientRad * 0.15, -gamma * 0.35, 'YXZ');
    };
  }

  buildVirtualHands() {
    const group = new THREE.Group();
    const handMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.3,
      transparent: true,
      opacity: 0.88
    });
    const jointMat = new THREE.MeshBasicMaterial({ color: 0x5eead4 });

    const makeHand = (side) => {
      const h = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.48), handMat);
      palm.position.set(0, 0, 0);
      h.add(palm);
      // 4 Fingers + Thumb
      const fingers = [];
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.32), handMat);
        f.position.set(-0.15 + i * 0.1, 0.01, -0.34);
        h.add(f);
        fingers.push(f);
      }
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.24), handMat);
      thumb.position.set(side * -0.26, 0, -0.1);
      thumb.rotation.y = side * 0.5;
      h.add(thumb);
      // Glowing quartz wrist band
      const wrist = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 16), jointMat);
      wrist.position.set(0, 0, 0.26);
      h.add(wrist);

      // Right hand pointer laser ray
      if (side === 1) {
        const rayGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.02, -0.5),
          new THREE.Vector3(0, 0.02, -16)
        ]);
        const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.65 }));
        h.add(ray);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), jointMat);
        dot.position.set(0, 0.02, -4);
        h.add(dot);
      }
      h.userData.fingers = fingers;
      return h;
    };

    this.leftHand = makeHand(-1);
    this.rightHand = makeHand(1);
    group.add(this.leftHand, this.rightHand);
    return group;
  }

  async detectCapabilities() {
    let webxrSupported = false;
    if ('xr' in navigator && navigator.xr) {
      try {
        webxrSupported = await navigator.xr.isSessionSupported('immersive-vr');
      } catch {
        webxrSupported = false;
      }
    }
    const gyroPossible = typeof DeviceOrientationEvent !== 'undefined';
    return { webxrSupported, gyroPossible };
  }

  async requestGyroPermission() {
    if (typeof DeviceOrientationEvent === 'undefined') {
      this.onNotice?.('Device orientation sensors are unavailable in this browser. Use touchscreen joysticks.');
      return false;
    }
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          this.onNotice?.('Motion sensor permission denied. Using joystick look controls.');
          return false;
        }
      } catch {
        this.onNotice?.('Could not request motion sensor permission.');
        return false;
      }
    }
    window.addEventListener('deviceorientation', this._onDeviceOrientation, true);
    return true;
  }

  async enterWebXR() {
    const caps = await this.detectCapabilities();
    if (!caps.webxrSupported) {
      this.onNotice?.('WebXR immersive-vr is not supported on this device/browser. Launching Mobile VR Box Split-Screen mode instead.');
      return this.enterMobileStereo();
    }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
      });
      this.xrSession = session;
      this.renderer.xr.enabled = true;
      await this.renderer.xr.setSession(session);
      this.mode = 'webxr';
      this.handsGroup.visible = true;
      session.addEventListener('end', () => {
        this.xrSession = null;
        this.renderer.xr.enabled = false;
        this.mode = 'none';
        this.handsGroup.visible = false;
      });
      return 'webxr';
    } catch (e) {
      this.onNotice?.(`WebXR launch failed (${e.message}). Switching to Mobile Split-Screen VR Box mode.`);
      return this.enterMobileStereo();
    }
  }

  async enterMobileStereo() {
    this.mode = 'mobile_stereo';
    this.handsGroup.visible = true;
    this.controls.enabled = false;
    this.baseYaw = this.camera.rotation.y;

    // Request landscape orientation & fullscreen gracefully where supported
    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      if (screen.orientation?.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {}

    if (this.headTrack) {
      await this.requestGyroPermission();
    }
    this.onNotice?.('Mobile VR Box Split-Screen active. Note: phone VR boxes track head rotation only — use on-screen joysticks & buttons for virtual hand interaction.');
    return 'mobile_stereo';
  }

  exitVR() {
    if (this.xrSession) {
      this.xrSession.end().catch(() => {});
      this.xrSession = null;
    }
    this.renderer.xr.enabled = false;
    this.renderer.setScissorTest(false);
    this.mode = 'none';
    this.handsGroup.visible = false;
    this.controls.enabled = true;
    window.removeEventListener('deviceorientation', this._onDeviceOrientation, true);
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (screen.orientation?.unlock) screen.orientation.unlock();
    } catch {}
    // Restore full viewport
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.renderer.setViewport(0, 0, size.x, size.y);
  }

  applySettings({ ipd, separation, fov, headTrack, vignette }) {
    if (ipd !== undefined) this.ipd = Number(ipd);
    if (separation !== undefined) this.separation = Number(separation);
    if (fov !== undefined) {
      this.fov = Number(fov);
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
    if (headTrack !== undefined) this.headTrack = !!headTrack;
    if (vignette !== undefined) this.vignette = !!vignette;
  }

  setHandsVisible(visible) {
    this.handsGroup.visible = visible;
  }

  setGrabState(grabbing) {
    this.isGrabbing = grabbing;
  }

  resetView() {
    this.camera.position.set(0, 8.5, 13.5);
    this.controls.target.set(0, 0.5, 0);
    this.camera.lookAt(0, 0.5, 0);
    this.controls.update();
    this.deviceEuler.set(0, 0, 0);
  }

  // Update movement from virtual joysticks & head tracking each frame
  update(dt, timeSec) {
    const moveSpeed = 7.5 * dt;
    const turnSpeed = 1.65 * dt;

    // Left joystick: move forward/back/strafe
    if (Math.abs(this.leftStick.x) > 0.05 || Math.abs(this.leftStick.y) > 0.05) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() > 0.0001) forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const delta = new THREE.Vector3()
        .addScaledVector(forward, -this.leftStick.y * moveSpeed)
        .addScaledVector(right, this.leftStick.x * moveSpeed);
      this.camera.position.add(delta);
      this.controls.target.add(delta);
    }

    // Right joystick: look / orbit rotate
    if (Math.abs(this.rightStick.x) > 0.05 || Math.abs(this.rightStick.y) > 0.05) {
      if (this.mode === 'mobile_stereo') {
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y -= this.rightStick.x * turnSpeed;
        this.camera.rotation.x = Math.max(-1.2, Math.min(1.2, this.camera.rotation.x - this.rightStick.y * turnSpeed * 0.7));
      } else {
        const offset = this.camera.position.clone().sub(this.controls.target);
        const sph = new THREE.Spherical().setFromVector3(offset);
        sph.theta -= this.rightStick.x * turnSpeed;
        sph.phi = Math.max(0.18, Math.min(Math.PI / 2 - 0.06, sph.phi + this.rightStick.y * turnSpeed * 0.65));
        offset.setFromSpherical(sph);
        this.camera.position.copy(this.controls.target).add(offset);
        this.camera.lookAt(this.controls.target);
      }
    }

    // Device orientation head tracking in Mobile VR Box mode
    if (this.mode === 'mobile_stereo' && this.headTrack && this.hasGyro) {
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.x = THREE.MathUtils.clamp(this.deviceEuler.x * 0.85, -1.1, 1.1);
      this.camera.rotation.y = this.baseYaw + this.deviceEuler.y * 0.85;
      this.camera.rotation.z = THREE.MathUtils.clamp(this.deviceEuler.z * 0.5, -0.4, 0.4);
    }

    // Position virtual hands smoothly in front of camera
    if (this.handsGroup.visible) {
      const bob = Math.sin(timeSec * 2.2) * 0.03;
      this.handsGroup.position.copy(this.camera.position);
      this.handsGroup.quaternion.copy(this.camera.quaternion);
      this.leftHand.position.set(-1.35, -0.95 + bob, -2.1);
      this.rightHand.position.set(1.25 + this.pointerRayDir.x * 0.6, -0.9 + bob - this.pointerRayDir.y * 0.4, -2.1);
      const curl = this.isGrabbing ? -0.45 : 0;
      for (const f of this.rightHand.userData.fingers || []) {
        f.rotation.x = curl;
      }
    }
  }

  // Render scene normally or side-by-side stereoscopic split-screen
  render() {
    if (this.mode !== 'mobile_stereo') {
      this.renderer.setScissorTest(false);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const w = size.x;
    const h = size.y;
    const halfW = Math.floor(w / 2);

    this.camera.updateMatrixWorld();
    const eyeHalf = this.ipd * 4.0; // scaled to workbench cm units
    const aspect = halfW / Math.max(1, h);

    // Prepare left & right stereo cameras
    const copyCam = (cam, offsetX) => {
      cam.fov = this.fov;
      cam.aspect = aspect;
      cam.near = this.camera.near;
      cam.far = this.camera.far;
      cam.updateProjectionMatrix();
      cam.position.copy(this.camera.position);
      cam.quaternion.copy(this.camera.quaternion);
      cam.translateX(offsetX);
    };
    copyCam(this.leftCam, -eyeHalf);
    copyCam(this.rightCam, eyeHalf);

    const sepPx = Math.round(this.separation * 40);
    this.renderer.setScissorTest(true);

    // Left eye
    this.renderer.setViewport(-sepPx, 0, halfW, h);
    this.renderer.setScissor(0, 0, halfW, h);
    this.renderer.render(this.scene, this.leftCam);

    // Right eye
    this.renderer.setViewport(halfW + sepPx, 0, halfW, h);
    this.renderer.setScissor(halfW, 0, halfW, h);
    this.renderer.render(this.scene, this.rightCam);

    this.renderer.setScissorTest(false);
  }
}
