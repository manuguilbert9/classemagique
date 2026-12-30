'use client';
import { useState } from 'react';
import {
  ChevronRight,
  UserRoundPlus,
  UsersRound,
  Eye,
  EyeOff,
  UserRound,
  BookOpen,
  CalendarDays,
  NotebookPen,
  Search,
} from 'lucide-react';
import {
  pupilCode,
  removeProfile,
  saveProfile,
  type Profile,
  type ProfileEdit,
} from '@/services/teacher-class';
import {
  difficultesDuDomaine,
  ECHELLE_SCOLAIRE,
  libelleNiveauScolaire,
  type NiveauScolaire,
} from '@/lib/niveaux-scolaires';
import { allSkillCategories, skills, type SkillCategory } from '@/lib/skills';
import { namesMatch } from '@/lib/teacher-space';
import { Editor } from './space/editor';
import type { Directory } from './space/class-list';

function Account({
  actor,
  roster,
  go,
  done,
  student,
  close,
}: Directory & { student?: Profile; close: () => void }) {
  const self = student?.id === actor;
  const [name, rename] = useState(student?.name || '');
  const [group, assign] = useState(student?.groupId || '');
  const [code, typeCode] = useState('');
  const [revealed, reveal] = useState('');
  const [reading, read] = useState(false);
  const [photo, upload] = useState<File>();
  const [showPhoto, display] = useState(student?.showPhoto ?? true);
  const [changes, change] = useState<ProfileEdit>({});
  const canWork = student && roster.p3.includes(student.id);
  const patch: ProfileEdit = { ...changes };
  if (code) patch.code = code;
  if (name.trim() !== student?.name) patch.name = name.trim();
  if ((student?.groupId || '') !== group) patch.groupId = group;
  if (student && showPhoto !== (student.showPhoto ?? true)) patch.showPhoto = showPhoto;
  const edited = !!photo || Object.keys(patch).length > 0;
  const valid = !!name.trim() && (!code ? !!student : code.length === 4);
  async function showCode() {
    if (!student || reading) return;
    if (revealed) {
      reveal('');
      return;
    }
    read(true);
    try {
      reveal((await pupilCode(actor, student.id)) || 'Indisponible');
    } catch {
      reveal('Indisponible');
    } finally {
      read(false);
    }
  }
  function setDomain(domain: SkillCategory, level: NiveauScolaire) {
    change((prev) => ({
      ...prev,
      niveauxParDomaine: {
        ...student?.niveauxParDomaine,
        ...prev.niveauxParDomaine,
        [domain]: level,
      },
      levels: { ...student?.levels, ...prev.levels, ...difficultesDuDomaine(domain, level) },
    }));
  }
  return (
    <Editor
      title={self ? 'Mon compte' : student ? student.name : 'Ajouter un élève'}
      save={() => saveProfile(actor, student?.id || '', patch, photo)}
      saved={done}
      success={student ? 'Modifications enregistrées.' : 'Compte créé.'}
      close={close}
      action={student ? 'Enregistrer' : 'Créer le compte'}
      disabled={!valid || !edited}
      remove={
        student && !self
          ? {
              title: 'Supprimer ce compte',
              description:
                'Supprimer le compte de ' +
                student.name +
                ' ? Cet élève perdra son accès à Classe Magique. Cette suppression est définitive.',
              run: () => removeProfile(actor, student.id),
            }
          : undefined
      }
    >
      {student && !self && !edited && (
        <div className="tc-shortcuts">
          {canWork && (
            <>
              <button
                type="button"
                className="tc-button"
                onClick={() => go('entrainements', student.id)}
              >
                <BookOpen size={16} aria-hidden />
                Entraînements
              </button>
              <button type="button" className="tc-button" onClick={() => go('devoirs', student.id)}>
                <CalendarDays size={16} aria-hidden />
                Devoirs
              </button>
            </>
          )}
          <button type="button" className="tc-button" onClick={() => go('cahiers', student.id)}>
            <NotebookPen size={16} aria-hidden />
            Cahier
          </button>
        </div>
      )}
      <label className="tc-field">
        {self ? 'Nom du compte' : 'Prénom'}
        <input
          required
          value={name}
          onChange={(e) => rename(e.target.value)}
          maxLength={100}
          autoComplete="off"
        />
      </label>
      {!self && (
        <label className="tc-field">
          Groupe
          <select value={group} onChange={(e) => assign(e.target.value)}>
            <option value="">Sans groupe</option>
            {group && !roster.groups.some((g) => g.id === group) && (
              <option value={group}>Groupe indisponible</option>
            )}
            {roster.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {student && !self && (
        <div className="tc-row-actions">
          <button type="button" className="tc-button" disabled={reading} onClick={showCode}>
            {revealed ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
            {revealed ? 'Masquer le code' : 'Voir le code'}
          </button>
          <output className="tc-digits">{revealed}</output>
        </div>
      )}
      <label className="tc-field">
        {student ? 'Nouveau code' : 'Code à 4 chiffres'}
        <input
          type="password"
          autoComplete="new-password"
          pattern="[0-9]{4}"
          required={!student}
          inputMode="numeric"
          maxLength={4}
          value={code}
          onChange={(e) => {
            typeCode(e.target.value.replace(/\D/g, ''));
            reveal('');
          }}
          placeholder={student ? 'Vide si inchangé' : '4 chiffres'}
        />
      </label>
      {student ? (
        <details className="tc-disclosure">
          <summary>Photo du profil</summary>
          {student.photoURL && (
            <img
              className="tc-photo"
              alt="Photo actuelle"
              src={student.photoURL}
              width={80}
              height={80}
            />
          )}
          <label className="tc-field">
            Nouvelle photo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
          <label className="tc-check">
            <input
              type="checkbox"
              checked={showPhoto}
              onChange={(e) => display(e.target.checked)}
            />
            Afficher la photo du profil
          </label>
        </details>
      ) : (
        <p className="tc-footnote">Le parcours de la période se prépare séparément.</p>
      )}
      {student && !self && (
        <details className="tc-disclosure">
          <summary>Anciens exercices</summary>
          <p className="tc-footnote">
            Ces niveaux sont réservés aux archives. Ton programme de P3 reste inchangé.
          </p>
          {allSkillCategories.map((domain) => {
            const level = (patch.niveauxParDomaine || student.niveauxParDomaine)?.[domain] || '';
            return (
              <label className="tc-option" key={domain}>
                {domain}
                <select
                  value={level}
                  onChange={(e) => setDomain(domain, e.target.value as NiveauScolaire)}
                >
                  <option value="" disabled>
                    À choisir
                  </option>
                  {ECHELLE_SCOLAIRE.map((n) => (
                    <option key={n} value={n}>
                      {libelleNiveauScolaire(n)}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
          <details>
            <summary>Détail par exercice</summary>
            {skills
              .filter((s) => !s.isTool)
              .map((s) => (
                <div key={s.slug} className="tc-option">
                  <span>{s.name}</span>
                  <span>
                    {student.enabledSkills?.[s.slug] === false
                      ? 'Désactivé'
                      : (patch.levels || student.levels)?.[s.slug] || '—'}
                  </span>
                </div>
              ))}
          </details>
        </details>
      )}
    </Editor>
  );
}

export function StudentManager(props: Directory) {
  const { actor, roster } = props;
  const [editing, edit] = useState<Profile | 'new'>();
  const [search, find] = useState('');
  const [filter, select] = useState('');
  const owner = roster.students.find((s) => s.id === actor);
  const groupOf = (s: Profile) => roster.groups.find((g) => g.id === s.groupId);
  const pupils = roster.students.filter(
    (s) =>
      s.id !== actor &&
      namesMatch(s.name, search) &&
      (!filter || (filter === '-' ? !groupOf(s) : s.groupId === filter))
  );
  return (
    <>
      <div className="tc-row-title tc-admin-head">
        <label className="tc-search">
          <Search size={18} aria-hidden />
          <span className="sr-only">Rechercher un prénom</span>
          <input
            type="search"
            value={search}
            placeholder="Rechercher un prénom"
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <label className="tc-filter">
          <span className="sr-only">Filtrer par groupe</span>
          <select value={filter} onChange={(e) => select(e.target.value)}>
            <option value="">Tous les groupes</option>
            {roster.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            <option value="-">Sans groupe</option>
          </select>
        </label>
        <a className="tc-button" href="#groupes">
          <UsersRound size={18} aria-hidden />
          Gérer les groupes
        </a>
        <button className="tc-button tc-primary" type="button" onClick={() => edit('new')}>
          <UserRoundPlus size={18} aria-hidden />
          Ajouter un élève
        </button>
      </div>
      <div className="tc-surface tc-directory">
        {pupils.map((s) => (
          <button type="button" key={s.id} onClick={() => edit(s)} className="tc-entry">
            <span className="tc-avatar" aria-hidden>
              {s.name.slice(0, 1).toUpperCase()}
            </span>
            <strong>{s.name}</strong>
            <span>{groupOf(s)?.name || 'Sans groupe'}</span>
            <ChevronRight size={18} aria-hidden />
          </button>
        ))}
        {!pupils.length && (
          <p className="tc-empty" role="status">
            Aucun élève pour cette sélection.
          </p>
        )}
      </div>
      {owner && (
        <button type="button" className="tc-link tc-refresh" onClick={() => edit(owner)}>
          <UserRound size={18} aria-hidden />
          Mon compte
        </button>
      )}
      {editing && (
        <Account
          {...props}
          student={editing === 'new' ? undefined : editing}
          close={() => edit(undefined)}
        />
      )}
    </>
  );
}
