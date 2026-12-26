package dev.hishaam.hermes.unit;

import static org.assertj.core.api.Assertions.assertThat;

import dev.hishaam.hermes.dto.ApiResponse;
import dev.hishaam.hermes.exception.AppException;
import dev.hishaam.hermes.exception.GlobalExceptionHandler;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;

class GlobalExceptionHandlerTest {

  private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

  @Test
  void notFoundReturns404WithNotFoundCode() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleAppException(AppException.notFound("Event not found"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    assertResponseError(response, "NOT_FOUND", "Event not found");
  }

  @Test
  void forbiddenReturns403() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleAppException(AppException.forbidden("Access denied"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    assertResponseError(response, "FORBIDDEN", "Access denied");
  }

  @Test
  void conflictReturns409() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleAppException(AppException.conflict("Quiz has an active session"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    assertResponseError(response, "CONFLICT", "Quiz has an active session");
  }

  @Test
  void badRequestReturns400() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleAppException(
            AppException.badRequest("Questions must have at least 2 options"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    assertResponseError(response, "BAD_REQUEST", "Questions must have at least 2 options");
  }

  @Test
  void unauthorizedReturns401() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleAppException(AppException.unauthorized("Invalid token"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    assertResponseError(response, "UNAUTHORIZED", "Invalid token");
  }

  @Test
  void internalErrorReturns500() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleAppException(AppException.internalError("Something went wrong"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
    assertResponseError(response, "INTERNAL_ERROR", "Something went wrong");
  }

  @Test
  void validationFailureReturns400WithAggregatedMessages() throws Exception {
    BeanPropertyBindingResult bindingResult = new BeanPropertyBindingResult(new Object(), "target");
    bindingResult.addError(new FieldError("target", "title", "Title is required"));
    bindingResult.addError(new FieldError("target", "email", "Email must be valid"));
    MethodArgumentNotValidException ex = new MethodArgumentNotValidException(null, bindingResult);

    ResponseEntity<Object> response = handler.handleException(ex, webRequest());

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    assertThat(response.getBody()).isInstanceOf(ApiResponse.class);
    ApiResponse<?> body = (ApiResponse<?>) response.getBody();
    assertThat(body.success()).isFalse();
    assertThat(body.error().code()).isEqualTo("VALIDATION_ERROR");
    assertThat(body.error().message())
        .contains("Title is required")
        .contains("Email must be valid");
  }

  @Test
  void requestsRefusedByTheFrameworkKeepTheirClientErrorStatus() throws Exception {
    ResponseEntity<Object> response =
        handler.handleException(
            new HttpRequestMethodNotSupportedException("GET", List.of("POST")), webRequest());

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
    assertThat(response.getBody()).isInstanceOf(ApiResponse.class);
    ApiResponse<?> body = (ApiResponse<?>) response.getBody();
    assertThat(body.success()).isFalse();
    assertThat(body.error().code()).isEqualTo("METHOD_NOT_ALLOWED");
  }

  @Test
  void uniqueKeyRacesReturn409() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleDataIntegrity(new DataIntegrityViolationException("duplicate key"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    assertThat(requireBody(response).error().code()).isEqualTo("CONFLICT");
  }

  @Test
  void genericExceptionReturns500WithOpaqueMessage() {
    ResponseEntity<ApiResponse<Void>> response =
        handler.handleGeneric(new RuntimeException("DB connection refused"));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
    assertThat(requireBody(response).error().code()).isEqualTo("INTERNAL_ERROR");
    assertThat(requireBody(response).error().message()).isEqualTo("An unexpected error occurred");
  }

  private static WebRequest webRequest() {
    return new ServletWebRequest(new MockHttpServletRequest());
  }

  private static void assertResponseError(
      ResponseEntity<ApiResponse<Void>> response, String code, String message) {
    assertThat(requireBody(response).error().code()).isEqualTo(code);
    assertThat(requireBody(response).error().message()).isEqualTo(message);
  }

  private static ApiResponse<Void> requireBody(ResponseEntity<ApiResponse<Void>> response) {
    assertThat(response.hasBody()).isTrue();
    ApiResponse<Void> body = response.getBody();
    assertThat(body).isNotNull();
    assertThat(body.success()).isFalse();
    assertThat(body.error()).isNotNull();
    return body;
  }
}
