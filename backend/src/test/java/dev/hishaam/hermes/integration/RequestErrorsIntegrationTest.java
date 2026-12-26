package dev.hishaam.hermes.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import dev.hishaam.hermes.support.BaseIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

class RequestErrorsIntegrationTest extends BaseIntegrationTest {

  @Test
  void aMalformedJsonBodyIsABadRequest() throws Exception {
    JsonNode error =
        errorOf(
            post("/api/sessions/join").contentType(MediaType.APPLICATION_JSON).content("{not json"),
            400);
    assertThat(error.path("code").asString()).isEqualTo("BAD_REQUEST");
  }

  @Test
  void aMissingRequiredHeaderIsABadRequest() throws Exception {
    JsonNode error = errorOf(get("/api/sessions/1/my-results"), 400);
    assertThat(error.path("code").asString()).isEqualTo("BAD_REQUEST");
    assertThat(error.path("message").asString()).contains("X-Rejoin-Token");
  }

  @Test
  void aNonNumericPathIdIsABadRequest() throws Exception {
    JsonNode error =
        errorOf(
            post("/api/sessions/abc/answers").contentType(MediaType.APPLICATION_JSON).content("{}"),
            400);
    assertThat(error.path("code").asString()).isEqualTo("BAD_REQUEST");
  }

  @Test
  void anUnsupportedHttpMethodIsMethodNotAllowed() throws Exception {
    JsonNode error = errorOf(get("/api/sessions/join"), 405);
    assertThat(error.path("code").asString()).isEqualTo("METHOD_NOT_ALLOWED");
  }

  @Test
  void anUnsupportedContentTypeIsRejectedAsSuch() throws Exception {
    JsonNode error =
        errorOf(post("/api/sessions/join").contentType(MediaType.TEXT_PLAIN).content("hello"), 415);
    assertThat(error.path("code").asString()).isEqualTo("UNSUPPORTED_MEDIA_TYPE");
  }

  private JsonNode errorOf(MockHttpServletRequestBuilder request, int expectedStatus)
      throws Exception {
    MvcResult result = mockMvc.perform(request).andReturn();
    assertThat(result.getResponse().getStatus()).isEqualTo(expectedStatus);
    JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
    assertThat(body.path("success").asBoolean()).isFalse();
    return body.path("error");
  }
}
