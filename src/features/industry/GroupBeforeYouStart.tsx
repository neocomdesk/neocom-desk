import { useTranslation } from 'react-i18next';
import { Panel, ValueList, ValueRow } from '@/components/ui';
import { romanLevel } from '@/engine/projection';
import { SkillLink } from '@/features/entities';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type { GroupMissing } from './groupMissing';
import { SkillGateMarker } from './SkillGateMarker';

export function GroupBeforeYouStart({
  missing,
  catalog,
  characterNames,
  planName,
}: {
  missing: GroupMissing;
  catalog: BlueprintCatalog;
  characterNames: ReadonlyMap<number, string>;
  planName: string;
}) {
  const { t } = useTranslation();
  const { skills, blueprints } = missing;
  if (skills.length === 0 && blueprints === 0) return null;
  const nameForSkill = (typeID: number) => nameForType(catalog, typeID);

  return (
    <Panel title={t('industry.groupBeforeTitle')}>
      <div className="space-y-2">
        {skills.length > 0 && (
          <ValueList className="text-xs">
            {skills.map((skill) => (
              <ValueRow
                key={skill.typeID}
                label={
                  <span>
                    <SkillLink typeId={skill.typeID}>
                      {`${nameForSkill(skill.typeID)} ${romanLevel(skill.needLevel)}`}
                    </SkillLink>
                    <SkillGateMarker
                      lockOnly
                      verdict={{
                        gated: true,
                        shortfall: [skill],
                        bestCharacterId: skill.characterId,
                      }}
                      nameForSkill={nameForSkill}
                      nameForCharacter={(id) => characterNames.get(id) ?? `#${id}`}
                      newPlanName={planName}
                    />
                  </span>
                }
                value={t('industry.groupBeforePlans', { count: skill.plans })}
              />
            ))}
          </ValueList>
        )}
        {blueprints > 0 && (
          <p className="text-xs text-warning">
            {t('industry.groupBeforeBlueprints', { count: blueprints })}
          </p>
        )}
      </div>
    </Panel>
  );
}
