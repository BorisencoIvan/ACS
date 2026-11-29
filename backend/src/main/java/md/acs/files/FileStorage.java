package md.acs.files;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Component
public class FileStorage {
    private static final Logger LOG = LoggerFactory.getLogger(FileStorage.class);

    public enum Folder {
        MANUALS("manuals", 40),
        SUPPORT("support", 10);

        private final String name;
        private final int limitMb;

        Folder(String name, int limitMb) {
            this.name = name;
            this.limitMb = limitMb;
        }
    }

    private final Path directory;

    public FileStorage(@Value("${acs.storage.directory}") String directory) {
        this.directory = Path.of(directory).toAbsolutePath().normalize();
    }

    public StoredFile save(Folder folder, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Выберите файл для загрузки.");
        }
        if (file.getSize() > folder.limitMb * 1024L * 1024L) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Максимальный размер файла — "
                    + folder.limitMb + " МБ.");
        }

        String name = safeFileName(file.getOriginalFilename());
        UUID id = UUID.randomUUID();
        Path destination = path(folder, id);
        try (var input = new BufferedInputStream(file.getInputStream())) {
            input.mark(12);
            String signature = new String(input.readNBytes(12), StandardCharsets.ISO_8859_1);
            input.reset();
            String mediaType;
            if (folder == Folder.MANUALS) {
                if (!signature.startsWith("%PDF-")) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Выберите руководство в формате PDF.");
                }
                if (!name.toLowerCase(Locale.ROOT).endsWith(".pdf")) name += ".pdf";
                mediaType = MediaType.APPLICATION_PDF_VALUE;
            } else {
                mediaType = imageType(signature);
            }
            Files.createDirectories(destination.getParent());
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) delete(destination);
                }
            });
            Files.copy(input, destination);
            return new StoredFile(id, name, mediaType, file.getSize());
        } catch (IOException failure) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сохранить файл.", failure);
        }
    }

    public Resource resource(Folder folder, UUID id) {
        return new FileSystemResource(path(folder, id));
    }

    public void deleteAfterCommit(Folder folder, UUID id) {
        Path file = path(folder, id);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                delete(file);
            }
        });
    }

    public static ResponseEntity<Resource> response(Resource file, String name, long size, MediaType type, boolean inline) {
        if (!file.isReadable()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Файл недоступен на сервере.");
        }
        ContentDisposition disposition = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(name, StandardCharsets.UTF_8).build();
        return ResponseEntity.ok().contentType(type).contentLength(size)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(file);
    }

    private Path path(Folder folder, UUID id) {
        return directory.resolve(folder.name).resolve(id.toString());
    }

    private static void delete(Path file) {
        try {
            Files.deleteIfExists(file);
        } catch (IOException failure) {
            LOG.warn("Не удалось удалить файл {}", file, failure);
        }
    }

    private static String safeFileName(String original) {
        String value = original == null ? "" : original;
        String name = value.substring(Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\')) + 1)
                .replaceAll("[\\p{Cc}\\p{Cf}<>:\"|?*]", "_").strip().replaceAll("[. ]+$", "");
        if (name.length() > 176) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Имя файла слишком длинное.");
        }
        return name.isEmpty() ? "Файл" : name;
    }

    private static String imageType(String signature) {
        if (signature.startsWith("\u00ff\u00d8\u00ff")) return MediaType.IMAGE_JPEG_VALUE;
        if (signature.startsWith("\u0089PNG\r\n\032\n")) return MediaType.IMAGE_PNG_VALUE;
        if (signature.startsWith("GIF87a") || signature.startsWith("GIF89a")) return MediaType.IMAGE_GIF_VALUE;
        if (signature.startsWith("RIFF") && signature.startsWith("WEBP", 8)) return "image/webp";
        return MediaType.APPLICATION_OCTET_STREAM_VALUE;
    }

    public record StoredFile(UUID id, String name, String mediaType, long size) {}
}
