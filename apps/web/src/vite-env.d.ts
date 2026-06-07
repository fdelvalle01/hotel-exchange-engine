/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_COLYSEUS_URL: string;
  readonly VITE_ROOM_DEBUG: string;
  readonly VITE_NET_DEBUG: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
