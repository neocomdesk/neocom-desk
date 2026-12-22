import { db } from '@/db';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { buildGroupsFor, useBuildGroups, withBuildGroups } from './buildGroups';
import { useExpandedGroups } from './expandedGroups';

export async function adoptVisitorBuilds(characterId: number): Promise<boolean> {
  const movedSkillPlans = await adoptVisitorSkillPlans(characterId).catch(() => 0);
  const moved = await db.buildPlans
    .where('characterId')
    .equals(VISITOR_OWNER_ID)
    .modify({ characterId });
  await useBuildGroups.getState().hydrate();
  const value = useBuildGroups.getState().value;
  const visitorGroups = buildGroupsFor(value, VISITOR_OWNER_ID);
  if (visitorGroups.length > 0) {
    const without = withBuildGroups(value, VISITOR_OWNER_ID, []);
    await useBuildGroups
      .getState()
      .setValue(
        withBuildGroups(without, characterId, [
          ...buildGroupsFor(without, characterId),
          ...visitorGroups,
        ])
      );
  }
  const movedExpanded = await adoptVisitorExpandedGroups(characterId).catch(() => false);
  return movedSkillPlans > 0 || moved > 0 || visitorGroups.length > 0 || movedExpanded;
}

async function adoptVisitorSkillPlans(characterId: number): Promise<number> {
  return db.skillPlans.where('characterId').equals(VISITOR_OWNER_ID).modify({ characterId });
}

async function adoptVisitorExpandedGroups(characterId: number): Promise<boolean> {
  await useExpandedGroups.getState().hydrate();
  const rest = { ...useExpandedGroups.getState().value };
  const visitorIds = rest[VISITOR_OWNER_ID] ?? [];
  delete rest[VISITOR_OWNER_ID];
  if (visitorIds.length === 0) return false;
  const own = rest[characterId] ?? [];
  await useExpandedGroups.getState().setValue({
    ...rest,
    [characterId]: [...own, ...visitorIds.filter((id) => !own.includes(id))],
  });
  return true;
}
