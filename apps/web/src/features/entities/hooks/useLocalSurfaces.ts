import { useEffect } from 'react';
import type { PetWorld } from '@laifos/entities';
import { observeSurfaces } from '../placement';
export function useLocalSurfaces(world: PetWorld, active: boolean) {
  useEffect(() => {
    world.surfaces = [];
    if (active)
      return observeSurfaces((items) => {
        world.surfaces = items;
      });
  }, [world, active]);
}
