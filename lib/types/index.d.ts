/**
 * dsh-model-vendor-badge — host half. The badge is pure client presentation:
 * everything it reads (the per-session ModelDirectory) is already a client
 * service, so this half only carries the package into the composition so the
 * `dsh.client` manifest reaches client-modules.
 */
export declare const name = "dsh-model-vendor-badge";
/** No host resources to register: the client half mounts the composer pill. */
export declare function apply(): void;
