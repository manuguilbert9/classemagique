// Une seule écriture à la fois pour le document ouvert. Si l’élève tape
// pendant un envoi, le retour aux fichiers attend aussi la dernière version.
export function createWritingSave(initial: string, write: (html: string) => Promise<{ success: boolean }>) {
    let draft = initial;
    let confirmed: string | null = initial;
    let pending: Promise<boolean> | undefined;

    async function send(content: string) {
        try {
            if ((await write(content)).success) {
                confirmed = content;
                return true;
            }
        } catch {
            // Le réseau peut aussi couper la réponse après l’écriture.
        }
        confirmed = null;
        return false;
    }

    async function flush(): Promise<boolean> {
        while (pending || draft !== confirmed) {
            if (!pending) {
                pending = send(draft).finally(() => { pending = undefined; });
            }
            if (!await pending) return false;
        }
        return true;
    }

    return {
        edit(html: string) { draft = html; },
        get content() { return draft; },
        get saved() { return !pending && draft === confirmed; },
        flush,
    };
}
