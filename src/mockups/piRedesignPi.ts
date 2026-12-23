import { createContext, useContext } from 'react';
import { piTier } from '@/engine/pi/chain';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { hostsOf, planetTypesOf, rawInputsOf } from '@/features/pi/productPlanets';
import { formatList } from '@/lib/listFormat';
import type { PiData } from '@/sde/types';
import { COLONIES, ISK_PER_DAY, type SampleColony } from './piRedesignFixtures';

export interface Product {
  typeId: number;
  name: string;
  tier: number;
}

export const title = (type: string) => type[0].toUpperCase() + type.slice(1);

export const orList = (names: readonly string[], word: 'or' | 'and' = 'or') =>
  formatList(names, word === 'and' ? 'conjunction' : 'disjunction');

export const nameOf = (typeId: number, pi: PiData) =>
  pi.schematics[String(typeId)]?.name ??
  pi.raw.find((raw) => raw.typeID === typeId)?.name ??
  String(typeId);

export const amount = (text: string | undefined) =>
  text === undefined ? -1 : parseFloat(text) * (text.endsWith('M') ? 1_000 : 1);

export function productsOf(pi: PiData): Product[] {
  return Object.entries(pi.schematics)
    .map(([key, schematic]) => ({
      typeId: Number(key),
      name: schematic.name,
      tier: piTier(Number(key), pi),
    }))
    .sort((a, b) => a.tier - b.tier || amount(ISK_PER_DAY[b.name]) - amount(ISK_PER_DAY[a.name]));
}

export const commonHosts = (typeId: number, pi: PiData): PlanetType[] =>
  planetTypesOf(pi).filter((type) =>
    rawInputsOf(typeId, pi).every((raw) => hostsOf(raw, pi).includes(type))
  );

export function ownershipOf(colonies: readonly SampleColony[]) {
  const types: readonly PlanetType[] = [...new Set(colonies.map((colony) => colony.type))].sort();
  const coloniesOn = (hosts: readonly PlanetType[]): string[] =>
    colonies.filter((colony) => hosts.includes(colony.type)).map((colony) => colony.name);
  return {
    any: colonies.length > 0,
    types,
    coloniesOn,
    makersOf: (name: string): string[] =>
      colonies
        .filter((colony) => colony.product.split(', ').includes(name))
        .map((colony) => colony.name),
    missingRaws: (typeId: number, pi: PiData): number[] =>
      rawInputsOf(typeId, pi).filter((raw) => coloniesOn(hostsOf(raw, pi)).length === 0),
    unlockedBy: (type: PlanetType, pi: PiData): Product[] =>
      productsOf(pi).filter((product) => {
        if (product.tier > 2) return false;
        const hosts = commonHosts(product.typeId, pi);
        return hosts.includes(type) && !hosts.some((host) => types.includes(host));
      }),
  };
}

export type Ownership = ReturnType<typeof ownershipOf>;

export const NOTHING_OWNED = ownershipOf([]);
export const SAMPLE_OWNED = ownershipOf(COLONIES);

export const OwnershipContext = createContext<Ownership>(SAMPLE_OWNED);

export const useOwnership = () => useContext(OwnershipContext);
