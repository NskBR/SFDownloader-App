import {
  FileText,
  FileVideo,
  FileAudio,
  FileArchive,
  Disc,
  File,
} from "lucide-react";

export const formatFileSize = (value: number | null | undefined): string => {
  if (value === null || value === undefined || value < 0) return "Desconhecido";
  if (value === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  );
  const size = value / Math.pow(1024, index);
  return `${size.toLocaleString("pt-BR", {
    minimumFractionDigits: index >= 3 ? 2 : index ? 1 : 0,
    maximumFractionDigits: 2,
  })} ${units[index]}`;
};

export function getFileItemIcon(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  if (["iso", "img", "nrg", "vcd"].includes(ext)) {
    return <Disc size={16} className="tc-file-icon" />;
  }
  if (["mkv", "mp4", "avi", "mov", "wmv", "flv", "webm"].includes(ext)) {
    return <FileVideo size={16} className="tc-file-icon" />;
  }
  if (["mp3", "flac", "wav", "aac", "ogg", "m4a"].includes(ext)) {
    return <FileAudio size={16} className="tc-file-icon" />;
  }
  if (["zip", "rar", "7z", "tar", "gz", "bz2", "xz"].includes(ext)) {
    return <FileArchive size={16} className="tc-file-icon" />;
  }
  if (["txt", "nfo", "md", "doc", "docx", "pdf", "sfv", "info"].includes(ext)) {
    return <FileText size={16} className="tc-file-icon" />;
  }
  return (
    <File
      size={16}
      className="tc-file-icon"
    />
  );
}
