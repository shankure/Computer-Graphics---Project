import * as THREE from 'three';

// Shared Materials and Geometries
const liftMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
const pylonGeo = new THREE.CylinderGeometry(1.2, 2, 40, 8);
const armGeo = new THREE.BoxGeometry(12, 1, 1);
const cableMat = new THREE.LineBasicMaterial({ color: 0x111111 });

const chairSeatGeo = new THREE.BoxGeometry(4, 0.5, 2);
const chairBackGeo = new THREE.BoxGeometry(4, 2, 0.2);
const chairHangerGeo = new THREE.CylinderGeometry(0.1, 0.1, 6);
const chairMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x4d2600 });

// Lift System
export function createLiftSystem(scene, getTerrainHeight, xPos, zStart, zEnd, isPrimary) {
    const group = new THREE.Group();
    const cablePoints = [];
    const chairs = [];
    const start = Math.min(zStart, zEnd);
    const end = Math.max(zStart, zEnd);
    const step = 40;
    const numChairs = 6;

    // Cable Path and Pylons
    for (let z = start; z <= end; z += step) {
        const y = getTerrainHeight(xPos, z) + 35;
        cablePoints.push(new THREE.Vector3(xPos, y, z));

        if (Math.abs(z - start) % 120 === 0) {
            const pylon = new THREE.Mesh(pylonGeo, liftMat);
            pylon.position.set(xPos, y / 2 - 5, z);
            // Thickened base scale
            pylon.scale.set(1.5, (y + 10) / 40, 1.5);
            group.add(pylon);

            const arm = new THREE.Mesh(armGeo, liftMat);
            arm.position.set(xPos, y, z);
            arm.scale.set(1.5, 1.2, 1);
            group.add(arm);
        }
    }

    // Spaced Chairs
    for (let i = 0; i < numChairs; i++) {
        const chairGroup = new THREE.Group();
        
        const hanger = new THREE.Mesh(chairHangerGeo, chairMat);
        hanger.position.y = -3;
        const seat = new THREE.Mesh(chairSeatGeo, chairMat);
        seat.position.y = -6;
        const back = new THREE.Mesh(chairBackGeo, chairMat);
        back.position.set(0, -5, -0.9);

        chairGroup.add(hanger, seat, back);
        
        // scalling chairs
        chairGroup.scale.set(1.8, 1.8, 1.8);
        group.add(chairGroup);

        chairs.push({
            mesh: chairGroup,
            progress: i / numChairs
        });
    }

    const cableGeo = new THREE.BufferGeometry().setFromPoints(cablePoints);
    const cableLine = new THREE.Line(cableGeo, cableMat);
    group.add(cableLine);
    scene.add(group);

    return { group, xPos, zStart, zEnd, chairs };
}

// Spawn Skier Data
export function spawnSkier(scene, slopeType, modelTemplate) {
    if (!modelTemplate) return null;

    const model = modelTemplate.clone();
    model.scale.set(5, 5, 5);
    scene.add(model);

    let config = { sideX: 0, zStart: 0, zEnd: 0, cW: 20 };

    if (slopeType === 'WIDE_CENTER') {
        config.sideX = (Math.random() - 0.5) * 150;
        config.zStart = -480;
        config.zEnd = -160;
        config.cW = 20 + Math.random() * 30;
    } else {
        const isLeft = slopeType === 'LEFT_TIGHT';
        config.sideX = (isLeft ? -140 : 140) + (Math.random() - 0.5) * 40;
        config.zStart = 480;
        config.zEnd = 160;
        config.cW = 8 + Math.random() * 12;
    }

    return {
        mesh: model,
        zStart: config.zStart,
        zEnd: config.zEnd,
        originalSideX: config.sideX,
        sideX: config.sideX,
        speed: 0.08 + Math.random() * 0.1,
        progress: Math.random(),
        cW: config.cW, // Curve width (how far left/right they turn)
        cF: 1.0 + Math.random() * 0.8, // Curve frequency (how fast they turn)
        off: Math.random() * Math.PI * 2, // Phase offset for sine wave (different starting point for turn)
        yOffset: 10, //Vertical offset to keep skier above terrain
        isReverse: config.zStart > 0
    };
}

export function animateSystems(delta, elapsed, liftSystems, skiers, getTerrainHeight, isNight) {
    // Skiers
    if (skiers && skiers.length > 0) {
        skiers.forEach(s => {
            if (!s || !s.mesh) return;
            s.progress += delta * s.speed; //independent of frame rate
            if (s.progress > 1) {
                s.progress = 0;
                s.sideX = s.originalSideX; //Reset horizontal starting position
            }
            const range = s.zEnd - s.zStart;
            const z = s.zStart + (s.progress * range);
            const phase = elapsed * s.cF + s.off;
            const x = s.sideX + (Math.sin(phase) * s.cW); // Sine-wave carving motion
            const terrainY = getTerrainHeight(x, z);
            s.mesh.position.set(x, terrainY + s.yOffset + (Math.sin(elapsed * 10) * 0.15), z);

            const slopeTilt = 0.8 + (s.progress * 0.4);
            s.mesh.rotation.x = s.isReverse ? -slopeTilt : slopeTilt; // forward-back tilt
            s.mesh.rotation.z = Math.sin(phase) * 0.7; // left-right leaning
            const baseRotation = s.isReverse ? 0 : Math.PI;
            s.mesh.rotation.y = baseRotation + (Math.cos(phase) * 0.3); // turn body left-right
        });
    }

    // Chairs - infinite loop logic
    if (liftSystems && liftSystems.length > 0 && !isNight) {
        liftSystems.forEach(system => {
            if (system.chairs) {
                system.chairs.forEach(chair => {
                    chair.progress -= delta * 0.05; 
                    
                    if (chair.progress < 0) chair.progress = 1;

                    const currZ = system.zStart + (system.zEnd - system.zStart) * chair.progress;
                    const currY = getTerrainHeight(system.xPos, currZ) + 35;

                    // keep the top of the scaled hanger on the cable
                    chair.mesh.position.set(system.xPos, currY - 5.5, currZ);
                    
                    chair.mesh.rotation.y = system.zEnd > system.zStart ? Math.PI : 0;
                    chair.mesh.rotation.z = Math.sin(elapsed * 2) * 0.05;
                });
            }
        });
    }
}

// Ski-Rack
export function createSkiRack(scene, x, z, getTerrainHeight) {
    const rackGroup = new THREE.Group();

    const bar = new THREE.Mesh(new THREE.BoxGeometry(15, 1, 1), woodMat);
    bar.position.set(0, 8, 0);
    rackGroup.add(bar);

    const legGeo = new THREE.BoxGeometry(1, 10, 1);
    const legL = new THREE.Mesh(legGeo, woodMat);
    legL.position.set(-6, 4, 0);
    legL.rotation.z = 0.2;
    rackGroup.add(legL);

    const legR = new THREE.Mesh(legGeo, woodMat);
    legR.position.set(6, 4, 0);
    legR.rotation.z = -0.2;
    rackGroup.add(legR);

    const groundY = getTerrainHeight(x, z);
    rackGroup.position.set(x, groundY, z);

    scene.add(rackGroup);
}