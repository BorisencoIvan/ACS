package md.acs;

import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {

    @ExceptionHandler(ResponseStatusException.class)
    public ProblemDetail requestFailed(ResponseStatusException error) {
        return error.getBody();
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ProblemDetail invalidBody() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Проверьте данные запроса.");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ProblemDetail fileTooLarge() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.PAYLOAD_TOO_LARGE, "Файл превышает допустимый размер.");
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ProblemDetail missingFile() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Выберите файл для загрузки.");
    }

    @ExceptionHandler(DataAccessResourceFailureException.class)
    public ProblemDetail databaseUnavailable() {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.SERVICE_UNAVAILABLE, "PostgreSQL временно недоступна.");
        problem.setProperty("code", "DATABASE_UNAVAILABLE");
        return problem;
    }
}
