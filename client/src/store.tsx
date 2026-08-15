import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Socket } from 'socket.io-client';
import type {
  ActivityEvent,
  DeviceRecord,
  FileItem,
  MovieItem,
  ServerInfo,
  SettingsView,
  TransferRecord,
  TransferRequest,
  UploadTask,
  ViewKey,
} from './types';
import * as api from './services/api';
import {
  connect,
  disconnect,
  getOrCreateDeviceId,
  getSocket,
  setDeviceName as persistDeviceName,
} from './services/socket';

interface Toast {
  id: string;
  kind: 'info' | 'success' | 'error';
  message: string;
}

interface ReceiveBuffer {
  parts: BlobPart[];
  size: number;
}

interface StoreValue {
  view: ViewKey;
  setView: (view: ViewKey) => void;
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  info: ServerInfo | null;
  settings: SettingsView | null;
  setSettings: (settings: SettingsView | null) => void;
  files: FileItem[];
  movies: MovieItem[];
  currentMovie: MovieItem | null;
  setCurrentMovie: (movie: MovieItem | null) => void;
  closeCinema: () => void;
  refreshMovies: () => Promise<void>;
  devices: DeviceRecord[];
  transfers: TransferRecord[];
  activity: ActivityEvent[];
  uploads: UploadTask[];
  pendingRequest: TransferRequest | null;
  socketStatus: 'connecting' | 'connected' | 'disconnected';
  myDeviceId: string;
  deviceName: string;
  toasts: Toast[];
  setDeviceName: (name: string) => void;
  refreshAll: () => Promise<void>;
  uploadFiles: (files: File[]) => void;
  uploadFolder: (files: File[]) => void;
  cancelUpload: (id: string) => void;
  requestTransfer: (fileId: string, toDeviceId: string) => void;
  respondToTransfer: (transferId: string, accept: boolean) => void;
  cancelTransfer: (transferId: string) => void;
  toast: (message: string, kind?: Toast['kind']) => void;
  dismissToast: (id: string) => void;
  
  // New auth & role states
  role: 'ROOT' | 'CLIENT' | 'PENDING' | 'REJECTED' | 'DISCONNECTED';
  setRole: (role: 'ROOT' | 'CLIENT' | 'PENDING' | 'REJECTED' | 'DISCONNECTED') => void;
  adminSession: { id: string; username: string; role: string } | null;
  setAdminSession: (session: { id: string; username: string; role: string } | null) => void;
  setupRequired: boolean;
  setSetupRequired: (req: boolean) => void;
  checkAuth: () => Promise<void>;
}

const StoreContext = createContext<StoreValue | null>(null);

const VIEW_TITLES: Record<ViewKey, string> = {
  overview: 'Overview',
  files: 'Files',
  folders: 'Folders',
  devices: 'Devices',
  transfers: 'Transfers',
  users: 'Users',
  permissions: 'Permissions',
  activity: 'Activity',
  settings: 'Settings',
  movies: 'Cinema',
  moviesAdmin: 'Add Movies',
};

const VIEW_KEYS: ViewKey[] = [
  'overview',
  'files',
  'folders',
  'devices',
  'transfers',
  'users',
  'permissions',
  'activity',
  'settings',
  'movies',
  'moviesAdmin',
];

function viewFromHash(): ViewKey {
  const raw = window.location.hash.replace(/^#\/?/, '');
  return (VIEW_KEYS as string[]).includes(raw) ? (raw as ViewKey) : 'overview';
}

let idCounter = 0;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [view, setViewState] = useState<ViewKey>(viewFromHash);
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('nox_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  });
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [currentMovie, setCurrentMovie] = useState<MovieItem | null>(null);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [uploads, setUploads] = useState<UploadTask[]>([]);
  const [pendingRequest, setPendingRequest] = useState<TransferRequest | null>(null);
  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [deviceName, setDeviceNameState] = useState<string>(() => localStorage.getItem('nox_device_name') || 'Unknown device');
  const [toasts, setToasts] = useState<Toast[]>([]);

  // New states
  const [role, setRole] = useState<'ROOT' | 'CLIENT' | 'PENDING' | 'REJECTED' | 'DISCONNECTED'>('CLIENT');
  const [adminSession, setAdminSession] = useState<{ id: string; username: string; role: string } | null>(null);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);

  const myDeviceId = useMemo(() => getOrCreateDeviceId(), []);
  const receiveBuffers = useRef<Map<string, ReceiveBuffer>>(new Map());
  const uploadControllers = useRef<Map<string, AbortController>>(new Map());

  const toast = useCallback((message: string, kind: Toast['kind'] = 'info') => {
    const id = `t-${Date.now()}-${idCounter++}`;
    setToasts((prev) => [...prev.slice(-4), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshFiles = useCallback(async () => {
    try {
      setFiles(await api.getFiles());
    } catch {
      /* ignore */
    }
  }, []);

  const refreshMovies = useCallback(async () => {
    try {
      setMovies(await api.getMovies());
    } catch {
      /* ignore */
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      setFiles(await api.getFiles());
      setMovies(await api.getMovies());
      setDevices(await api.getDevices());
      setActivity(await api.getActivity());
      setTransfers(await api.getTransfers());
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const socket: Socket = connect();
    setSocketStatus('connecting');

    socket.on('connect', () => {
      setSocketStatus('connected');
      // If we connect successfully, the device is approved
      if (role !== 'ROOT') {
        setRole('CLIENT');
        try {
          localStorage.setItem('nox_client_approved', '1');
        } catch {
          /* ignore */
        }
      }
      void refreshAll();
    });
    socket.on('disconnect', () => setSocketStatus('disconnected'));
    socket.on('connect_error', (err: any) => {
      setSocketStatus('disconnected');
      const msg = String(err.message || '').toLowerCase();
      if (msg.includes('block')) {
        setRole('REJECTED');
        try {
          localStorage.removeItem('nox_client_approved');
        } catch {
          /* ignore */
        }
      } else if (msg.includes('reject')) {
        setRole('REJECTED');
        try {
          localStorage.removeItem('nox_client_approved');
        } catch {
          /* ignore */
        }
      } else if (msg.includes('approval') || msg.includes('pending')) {
        setRole('PENDING');
      } else {
        setRole('DISCONNECTED');
      }
    });
    socket.on('device:registered', (record: DeviceRecord) => {
      setDeviceNameState(record.name);
    });
    socket.on('device:join', (record: DeviceRecord) => {
      if (record.deviceId !== myDeviceId) {
        toast(`${record.name} connected`, 'success');
      }
      setDevices((prev) => {
        const others = prev.filter((d) => d.deviceId !== record.deviceId);
        return [record, ...others];
      });
    });
    socket.on('device:leave', (record: DeviceRecord) => {
      if (record.deviceId !== myDeviceId) {
        toast(`${record.name} disconnected`, 'info');
      }
      setDevices((prev) => prev.filter((d) => d.deviceId !== record.deviceId));
    });
    socket.on('devices:update', (list: DeviceRecord[]) => setDevices(list));
    socket.on('files:update', (list: FileItem[]) => setFiles(list));
    socket.on('movies:update', (list: MovieItem[]) => setMovies(list));
    socket.on('activity:new', (event: ActivityEvent) => {
      setActivity((prev) => [event, ...prev].slice(0, 200));
    });

    socket.on('transfer:request', (req: TransferRequest) => {
      if (req.toDeviceId === myDeviceId) {
        setPendingRequest(req);
      }
    });

    socket.on('transfer:data', (payload: { transferId: string; chunk: ArrayBuffer | Uint8Array }) => {
      const buffer = receiveBuffers.current.get(payload.transferId);
      if (!buffer) {
        receiveBuffers.current.set(payload.transferId, { parts: [], size: 0 });
      }
      const entry = receiveBuffers.current.get(payload.transferId)!;
      const incoming = payload.chunk instanceof Uint8Array ? payload.chunk : new Uint8Array(payload.chunk);
      const copy = new Uint8Array(incoming.byteLength);
      copy.set(incoming);
      entry.parts.push(copy);
      entry.size += incoming.byteLength;
    });

    const finalizeIncoming = (record: TransferRecord) => {
      setTransfers((prev) => {
        const others = prev.filter((t) => t.transferId !== record.transferId);
        return [record, ...others];
      });
      const buffer = receiveBuffers.current.get(record.transferId);
      if (record.status === 'completed' && record.toDeviceId === myDeviceId && buffer) {
        const blob = new Blob(buffer.parts, { type: 'application/octet-stream' });
        receiveBuffers.current.delete(record.transferId);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = record.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        toast(`Received ${record.fileName}`, 'success');
      }
    };

    socket.on('transfer:start', (record: TransferRecord) => {
      setTransfers((prev) => {
        const others = prev.filter((t) => t.transferId !== record.transferId);
        return [record, ...others];
      });
    });

    socket.on('transfer:progress', (payload: { transferId: string; received: number; total: number; speed: number; eta: number; pct: number }) => {
      setTransfers((prev) =>
        prev.map((t) =>
          t.transferId === payload.transferId
            ? { ...t, status: 'active', received: payload.received, speed: payload.speed, eta: payload.eta }
            : t
        )
      );
    });

    socket.on('transfer:complete', finalizeIncoming);
    socket.on('transfer:reject', (payload: { transferId: string }) => {
      setTransfers((prev) => prev.map((t) => (t.transferId === payload.transferId ? { ...t, status: 'rejected' } : t)));
    });
    socket.on('transfer:cancel', (payload: { transferId: string }) => {
      setTransfers((prev) => prev.map((t) => (t.transferId === payload.transferId ? { ...t, status: 'cancelled' } : t)));
    });
    socket.on('transfer:error', (payload: { transferId: string; message: string }) => {
      setTransfers((prev) => prev.map((t) => (t.transferId === payload.transferId ? { ...t, status: 'failed', error: payload.message } : t)));
      toast(`Transfer failed: ${payload.message}`, 'error');
    });
    socket.on('transfer:done', (record: TransferRecord) => {
      finalizeIncoming(record);
      if (record.status === 'completed' && record.fromDeviceId === myDeviceId) {
        toast(`Sent ${record.fileName}`, 'success');
      }
    });

    window.addEventListener('nox:unauthorized', handleUnauthorized);

    return () => {
      window.removeEventListener('nox:unauthorized', handleUnauthorized);
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myDeviceId]);

  useEffect(() => {
    const onAuthed = () => {
      disconnect();
      connect();
      void refreshAll();
    };
    window.addEventListener('nox:authed', onAuthed);
    return () => window.removeEventListener('nox:authed', onAuthed);
  }, [refreshAll]);

  function handleUnauthorized() {
    window.location.reload();
  }

  const checkAuth = useCallback(async () => {
    try {
      // 1. Check setup required
      const statusRes = await fetch('/api/auth/setup-status');
      const statusData = await statusRes.json();
      setSetupRequired(statusData.setupRequired);

      if (statusData.setupRequired) {
        setRole('PENDING');
        return;
      }

      // 2. Check active Root session
      const sessionRes = await fetch('/api/auth/session');
      if (sessionRes.ok) {
        const sessionData = await sessionRes.json();
        setAdminSession(sessionData.user);
        setRole('ROOT');
        return;
      }

      setAdminSession(null);

      // Already-approved clients skip the approval gate on refresh.
      let approvedBefore = false;
      try {
        approvedBefore = localStorage.getItem('nox_client_approved') === '1';
      } catch {
        /* ignore */
      }
      if (approvedBefore) {
        setRole('CLIENT');
        return;
      }

      // 3. Check Device Approval Status for client devices
      const deviceRes = await fetch(`/api/auth/device-status?deviceId=${encodeURIComponent(myDeviceId)}`, {
        headers: { 'x-device-id': myDeviceId }
      });
      if (deviceRes.ok) {
        const devStatus = await deviceRes.json();
        if (!devStatus.registered) {
          // If not registered yet, we default to client, socket connection will register
          setRole('CLIENT');
        } else if (devStatus.blocked === 1 || devStatus.approved === -1) {
          setRole('REJECTED');
        } else if (devStatus.approved === 0) {
          setRole('PENDING');
        } else if (devStatus.approved === 1) {
          setRole('CLIENT');
        }
      } else {
        setRole('CLIENT');
      }
    } catch {
      setRole('DISCONNECTED');
    }
  }, [myDeviceId]);

  useEffect(() => {
    void checkAuth();
  }, []);

  useEffect(() => {
    void api.getInfo().then((i) => setInfo(i)).catch(() => undefined);
    void api.getSettings().then((s) => setSettings(s)).catch(() => undefined);
  }, [checkAuth]);

  const setView = useCallback((v: ViewKey) => {
    setViewState(v);
    document.title = `NØX — ${VIEW_TITLES[v]}`;
    if (window.location.hash !== `#/${v}`) {
      window.location.hash = `/${v}`;
    }
  }, []);

  // Sync view when the user navigates with the browser back/forward buttons.
  useEffect(() => {
    const onHashChange = () => {
      const v = viewFromHash();
      setViewState(v);
      document.title = `NØX — ${VIEW_TITLES[v]}`;
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Clients never see the Overview page — redirect them to Shared Files.
  useEffect(() => {
    if (role === 'CLIENT' && view === 'overview') {
      setView('files');
    }
  }, [role, view, setView]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nox_theme', theme);
  }, [theme]);

  const setTheme = useCallback((t: 'dark' | 'light') => {
    setThemeState(t);
  }, []);

  const setDeviceName = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, 40);
      persistDeviceName(clean || 'Unknown device');
      setDeviceNameState(clean || 'Unknown device');
      getSocket()?.emit('device:rename', { name: clean });
    },
    []
  );

  const uploadFiles = useCallback(
    (selected: File[]) => {
      for (const file of selected) {
        const id = `up-${Date.now()}-${idCounter++}`;
        const controller = new AbortController();
        uploadControllers.current.set(id, controller);
        setUploads((prev) => [
          ...prev,
          { id, name: file.name, size: file.size, progress: 0, status: 'uploading' },
        ]);
        void api
          .uploadFile(
            file,
            (percent) => {
              setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, progress: percent } : u)));
            },
            controller.signal
          )
          .then((result) => {
            uploadControllers.current.delete(id);
            if (result.ok) {
              setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, progress: 100, status: 'done' } : u)));
              toast(`Uploaded ${file.name}`, 'success');
            } else {
              setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, status: 'error', error: result.error } : u)));
              toast(result.error || 'Upload failed', 'error');
            }
            void refreshFiles();
          });
      }
    },
    [refreshFiles, toast]
  );

  const cancelUpload = useCallback((id: string) => {
    const controller = uploadControllers.current.get(id);
    controller?.abort();
    uploadControllers.current.delete(id);
    setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, status: 'cancelled' } : u)));
  }, []);

  const uploadFolder = useCallback(
    (selected: File[]) => {
      if (selected.length === 0) return;
      const id = `up-${Date.now()}-${idCounter++}`;
      const controller = new AbortController();
      uploadControllers.current.set(id, controller);
      const totalSize = selected.reduce((sum, f) => sum + f.size, 0);

      const fail = (message: string) => {
        uploadControllers.current.delete(id);
        setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, status: 'error', error: message } : u)));
        toast(message || 'Folder upload failed', 'error');
      };

      setUploads((prev) => [
        ...prev,
        { id, name: 'Compressing folder…', size: totalSize, progress: 0, status: 'zipping' },
      ]);

      void api
        .zipFiles(
          selected,
          (percent) => {
            setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, progress: Math.round(percent * 0.5) } : u)));
          }
        )
        .then(({ blob, rootName }) => {
          if (controller.signal.aborted) {
            uploadControllers.current.delete(id);
            setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, status: 'cancelled' } : u)));
            return;
          }
          const zipFile = new File([blob], `${rootName}.zip`, { type: 'application/zip' });
          setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, name: zipFile.name, status: 'uploading' } : u)));
          return api
            .uploadFile(
              zipFile,
              (percent) => {
                setUploads((prev) =>
                  prev.map((u) => (u.id === id ? { ...u, progress: 50 + Math.round(percent * 0.5) } : u))
                );
              },
              controller.signal
            )
            .then((result) => {
              uploadControllers.current.delete(id);
              if (result.ok) {
                setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, progress: 100, status: 'done' } : u)));
                toast(`Uploaded ${zipFile.name}`, 'success');
              } else {
                fail(result.error || 'Upload failed');
              }
              void refreshFiles();
            });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) {
            uploadControllers.current.delete(id);
            setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, status: 'cancelled' } : u)));
            return;
          }
          fail(err instanceof Error ? err.message : 'Failed to compress folder');
        });
    },
    [refreshFiles, toast]
  );

  const requestTransfer = useCallback((fileId: string, toDeviceId: string) => {
    getSocket()?.emit('transfer:request', { fileId, toDeviceId });
  }, []);

  const respondToTransfer = useCallback(
    (transferId: string, accept: boolean) => {
      getSocket()?.emit(accept ? 'transfer:accept' : 'transfer:reject', { transferId });
      setPendingRequest(null);
    },
    []
  );

  const cancelTransfer = useCallback((transferId: string) => {
    getSocket()?.emit('transfer:cancel', { transferId });
  }, []);

  const value: StoreValue = {
    view,
    setView,
    theme,
    setTheme,
    info,
    settings,
    setSettings,
    files,
    movies,
    currentMovie,
    setCurrentMovie,
    closeCinema: () => setCurrentMovie(null),
    refreshMovies,
    devices,
    transfers,
    activity,
    uploads,
    pendingRequest,
    socketStatus,
    myDeviceId,
    deviceName,
    toasts,
    setDeviceName,
    refreshAll,
    uploadFiles,
    uploadFolder,
    cancelUpload,
    requestTransfer,
    respondToTransfer,
    cancelTransfer,
    toast,
    dismissToast,
    
    // Export new states
    role,
    setRole,
    adminSession,
    setAdminSession,
    setupRequired,
    setSetupRequired,
    checkAuth,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
