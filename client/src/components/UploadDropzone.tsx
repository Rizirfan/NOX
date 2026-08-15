import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { FolderArchive, FolderUp, Upload } from 'lucide-react';
import { useStore } from '../store';
import { formatBytes } from '../services/api';

export default function UploadDropzone() {
  const { uploadFiles, uploadFolder, settings } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    const hasFolder = files.some((f) => f.webkitRelativePath);
    if (hasFolder) {
      uploadFolder(files);
    } else {
      uploadFiles(files);
    }
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    onFiles(e.target.files);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    onFiles(e.dataTransfer.files);
  };

  const pickFolder = () => folderRef.current?.click();

  const onFolderKey = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      pickFolder();
    }
  };

  const maxLabel = settings ? `Up to ${formatBytes(settings.maxFileSize)} per file.` : '';

  return (
    <div
      className={`dropzone ${dragging ? 'dragging' : ''}`}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      role="button"
      tabIndex={0}
      aria-label="Upload files or a folder. Drop files here or choose files."
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        onChange={onChange}
        aria-label="Choose files to upload"
      />
      <input
        ref={folderRef}
        type="file"
        onChange={onChange}
        aria-label="Choose a folder to upload as a ZIP"
        {...({ webkitdirectory: '' } as Record<string, string>)}
      />
      <div className="dropzone-icon">
        <Upload aria-hidden="true" />
      </div>
      <div className="dropzone-main">
        Drop files here
      </div>
      <div className="dropzone-or">or</div>
      <div className="dropzone-actions">
        <span className="file-input-label">
          <FolderUp size={15} aria-hidden="true" />
          Choose files
        </span>
        <span
          className="file-input-label file-input-label-ghost"
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            pickFolder();
          }}
          onKeyDown={onFolderKey}
          aria-label="Upload a folder as a ZIP"
        >
          <FolderArchive size={15} aria-hidden="true" />
          Upload folder as ZIP
        </span>
      </div>
      {maxLabel && <div className="dropzone-or">{maxLabel}</div>}
    </div>
  );
}
