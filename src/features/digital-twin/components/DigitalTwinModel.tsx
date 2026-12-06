import * as THREE from 'three';

export interface DigitalTwinModelProps {
  scene: THREE.Group;
}

export function DigitalTwinModel({ scene }: DigitalTwinModelProps) {
  return <primitive object={scene} dispose={null} />;
}
