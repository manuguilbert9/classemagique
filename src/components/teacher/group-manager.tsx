'use client';
import { useState } from 'react';
import { ChevronRight, Plus, UsersRound } from 'lucide-react';
import type { Group } from '@/services/groups';
import { editGroupArchive, saveClassGroup, type Profile } from '@/services/teacher-class';
import { allSkillCategories, skills, type SkillLevel } from '@/lib/skills';
import { Editor } from './space/editor';
import type { Directory } from './space/class-list';

const count = (n: number) => n + (n > 1 ? ' élèves' : ' élève');

function ArchiveGroup({
  actor,
  done,
  group,
  members,
  close,
}: Directory & { group: Group; members: Profile[]; close: () => void }) {
  const [levels, setLevels] = useState<Record<string, SkillLevel>>({});
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const modified = Object.keys(levels).length + Object.keys(enabled).length;
  return (
    <Editor
      title={'Archives · ' + group.name}
      close={close}
      saved={done}
      success="Réglages enregistrés."
      action="Appliquer au groupe"
      disabled={!modified}
      save={() =>
        editGroupArchive(
          actor,
          group.id,
          members.map((m) => m.id),
          levels,
          enabled
        )
      }
    >
      <p>
        Les choix modifiés ici s’appliquent aux anciens exercices des {count(members.length)} du
        groupe. Les entraînements de P3 restent inchangés.
      </p>
      {allSkillCategories.map((domain) => (
        <details className="tc-disclosure" key={domain}>
          <summary>{domain}</summary>
          {skills
            .filter((s) => s.category === domain && !s.isTool)
            .map((s) => {
              const same = (values: (string | undefined)[]) =>
                new Set(values).size === 1 ? values[0] : 'Différents';
              const current = same(members.map((m) => m.levels?.[s.slug]));
              const flag = same(
                members.map((m) => (m.enabledSkills?.[s.slug] === false ? 'Désactivé' : 'Activé'))
              );
              return (
                <div key={s.slug} className="tc-skill-setting">
                  <strong>{s.name}</strong>
                  <label className="tc-option">
                    Accès<span className="sr-only"> à {s.name}</span>
                    <select
                      value={enabled[s.slug] === undefined ? '' : String(enabled[s.slug])}
                      onChange={(e) => {
                        const next = { ...enabled };
                        if (!e.target.value) delete next[s.slug];
                        else next[s.slug] = e.target.value === 'true';
                        setEnabled(next);
                      }}
                    >
                      <option value="">{flag} · conserver</option>
                      <option value="true">Activer</option>
                      <option value="false">Désactiver</option>
                    </select>
                  </label>
                  {!s.isFixedLevel && !s.progressionLabel && (
                    <label className="tc-option">
                      Niveau<span className="sr-only"> pour {s.name}</span>
                      <select
                        value={levels[s.slug] || ''}
                        onChange={(e) => {
                          const next = { ...levels };
                          if (!e.target.value) delete next[s.slug];
                          else next[s.slug] = e.target.value as SkillLevel;
                          setLevels(next);
                        }}
                      >
                        <option value="">{current || 'Libre'} · conserver</option>
                        {(s.allowedLevels || ['A', 'B', 'C', 'D']).map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              );
            })}
        </details>
      ))}
    </Editor>
  );
}

function EditGroup(props: Directory & { group?: Group; close: () => void }) {
  const { actor, group, done, roster, close } = props;
  const [name, rename] = useState(group?.name || '');
  const [archive, open] = useState(false);
  const pupils = roster.students.filter((s) => s.id !== actor);
  const members = group ? pupils.filter((s) => s.groupId === group.id) : [];
  const [selected, select] = useState(() => new Set(members.map((s) => s.id)));
  const moves = pupils
    .filter((s) => selected.has(s.id) !== members.includes(s))
    .map((s) => ({ id: s.id, from: s.groupId || '', include: selected.has(s.id) }));
  const edited = !!moves.length || name.trim() !== group?.name;
  const base = { id: group?.id || '', previous: group?.name || '' };
  if (archive && group)
    return <ArchiveGroup {...props} group={group} members={members} close={() => open(false)} />;
  return (
    <Editor
      title={group ? 'Modifier le groupe' : 'Ajouter un groupe'}
      close={close}
      saved={done}
      success={group ? 'Groupe mis à jour.' : 'Groupe créé.'}
      action={group ? 'Enregistrer' : 'Créer le groupe'}
      disabled={!name.trim() || !edited}
      save={() => saveClassGroup(actor, { ...base, name, moves })}
      remove={
        group
          ? {
              title: 'Supprimer ce groupe',
              description:
                'Supprimer le groupe « ' +
                group.name +
                ' » ? Les élèves garderont leur compte et seront sans groupe.',
              run: () =>
                saveClassGroup(actor, { ...base, name: group.name, moves: [], remove: true }),
            }
          : undefined
      }
    >
      <label className="tc-field">
        Nom du groupe
        <input
          type="text"
          required
          maxLength={100}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <fieldset className="tc-members">
        <legend>{count(selected.size)} dans le groupe</legend>
        <p className="tc-footnote">
          Cocher un élève le déplace dans ce groupe. Le décocher le laisse sans groupe.
        </p>
        {pupils.map((s) => {
          const prior = roster.groups.find((g) => g.id === s.groupId);
          const checked = selected.has(s.id);
          return (
            <label key={s.id} className="tc-check">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(s.id);
                  else next.delete(s.id);
                  select(next);
                }}
              />
              <span>{s.name}</span>
              <small>
                {members.includes(s)
                  ? checked
                    ? ''
                    : 'Sans groupe'
                  : prior
                    ? checked
                      ? 'Quitte ' + prior.name
                      : prior.name
                    : checked
                      ? 'Ajouté'
                      : 'Sans groupe'}
              </small>
            </label>
          );
        })}
      </fieldset>
      {!!members.length && !edited && (
        <button type="button" className="tc-link" onClick={() => open(true)}>
          Régler les anciens exercices
          <ChevronRight size={17} aria-hidden />
        </button>
      )}
    </Editor>
  );
}
export function GroupManager(props: Directory) {
  const { actor, roster } = props;
  const [edit, show] = useState<Group | 'new'>();
  return (
    <>
      <div className="tc-row-title">
        <h2>
          {roster.groups.length} groupe{roster.groups.length > 1 ? 's' : ''}
        </h2>
        <button type="button" className="tc-button tc-primary" onClick={() => show('new')}>
          <Plus size={19} aria-hidden />
          Ajouter un groupe
        </button>
      </div>
      {!!roster.groups.length && (
        <div className="tc-surface tc-directory">
          {roster.groups.map((g) => (
            <button type="button" key={g.id} onClick={() => show(g)} className="tc-entry">
              <span className="tc-avatar" aria-hidden>
                <UsersRound size={20} />
              </span>
              <strong>{g.name}</strong>
              <span>
                {count(roster.students.filter((s) => s.id !== actor && s.groupId === g.id).length)}
              </span>
              <ChevronRight size={18} aria-hidden />
            </button>
          ))}
        </div>
      )}
      {edit && (
        <EditGroup
          {...props}
          group={edit === 'new' ? undefined : edit}
          close={() => show(undefined)}
        />
      )}
    </>
  );
}
