package com.example.backend.controllers;

import com.example.model.Camera;
import com.example.model.Fiber;
import com.example.model.Radio;
import com.example.repository.CameraRepository;
import com.example.repository.FiberRepository;
import com.example.repository.ProjectRepository;
import com.example.repository.RadioRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class MapControllerTest {

    @Mock
    private CameraRepository cameraRepository;

    @Mock
    private RadioRepository radioRepository;

    @Mock
    private FiberRepository fiberRepository;

    @Mock
    private ProjectRepository projectRepository;

    private MapController mapController;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;
    private LocalValidatorFactoryBean validator;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        mapController = new MapController(
                cameraRepository, radioRepository, fiberRepository, projectRepository, objectMapper);
        validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mockMvc = MockMvcBuilders.standaloneSetup(mapController)
                .setValidator(validator)
                .setControllerAdvice(new ApiExceptionHandler())
                .build();
    }

    @Test
    void rejectsCameraWithoutNameBeforeSaving() throws Exception {
        String body = """
                {"projectId":7,"name":" ","lat":50.6,"lng":17.9,"isVisible":true}
                """;

        mockMvc.perform(post("/api/map/cameras")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verify(cameraRepository, never()).save(any(Camera.class));
    }

    @Test
    void rejectsOutOfRangeCameraCoordinatesBeforeSaving() throws Exception {
        String body = """
                {"projectId":7,"name":"Test","lat":91,"lng":17.9,"isVisible":true}
                """;

        mockMvc.perform(post("/api/map/cameras")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());

        verify(cameraRepository, never()).save(any(Camera.class));
    }

    @Test
    void savesValidCameraWithoutAcceptingClientSuppliedId() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(cameraRepository.save(any(Camera.class))).thenAnswer(invocation -> invocation.getArgument(0));
        CameraRequest request = new CameraRequest(7L, "Kamera", null, null, null, 50.6, 17.9, true, 31);

        mockMvc.perform(post("/api/map/cameras")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Kamera"))
                .andExpect(jsonPath("$.lat").value(50.6))
                .andExpect(jsonPath("$.lng").value(17.9))
                .andExpect(jsonPath("$.iconSize").value(31));

        verify(cameraRepository).save(any(Camera.class));
    }

    @Test
    void savesMultipleCameraPhotosAndReturnsLegacyFirstPhoto() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(cameraRepository.save(any(Camera.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(post("/api/map/cameras")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":7,"name":"Kamera","lat":50.6,"lng":17.9,
                                 "photos":["data:image/png;base64,QQ==","data:image/jpeg;base64,Qg=="]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(2))
                .andExpect(jsonPath("$.photos[0]").value("data:image/png;base64,QQ=="))
                .andExpect(jsonPath("$.photoBase64").value("data:image/png;base64,QQ=="));
    }

    @Test
    void rejectsUnsupportedCameraPhotoFormats() throws Exception {
        mockMvc.perform(post("/api/map/cameras")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":7,"name":"Kamera","lat":50.6,"lng":17.9,
                                 "photos":["data:image/gif;base64,QQ=="]}
                                """))
                .andExpect(status().isBadRequest());

        verify(cameraRepository, never()).save(any(Camera.class));
    }

    @Test
    void savesValidRadio() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(radioRepository.save(any(Radio.class))).thenAnswer(invocation -> invocation.getArgument(0));
        RadioRequest request = new RadioRequest(
                7L, "Radio", null, null, null, 50.6, 17.9, true, 29);

        mockMvc.perform(post("/api/map/radios")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Radio"))
                .andExpect(jsonPath("$.lat").value(50.6))
                .andExpect(jsonPath("$.lng").value(17.9))
                .andExpect(jsonPath("$.iconSize").value(29));

        verify(radioRepository).save(any(Radio.class));
    }

    @Test
    void savesRadioWhenCoordinatesUseLatitudeAndLongitudeAndPhotoIsOmitted() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(radioRepository.save(any(Radio.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(post("/api/map/radios")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":7,"name":"Radio","latitude":50.6,"longitude":17.9}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Radio"))
                .andExpect(jsonPath("$.lat").value(50.6))
                .andExpect(jsonPath("$.lng").value(17.9));

        verify(radioRepository).save(any(Radio.class));
    }

    @Test
    void acceptsLegacySingleRadioPhotoAndReturnsItAsAList() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(radioRepository.save(any(Radio.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(post("/api/map/radios")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":7,"name":"Radio","lat":50.6,"lng":17.9,
                                 "photoBase64":"data:image/png;base64,QQ=="}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos[0]").value("data:image/png;base64,QQ=="))
                .andExpect(jsonPath("$.photoBase64").value("data:image/png;base64,QQ=="));
    }

    @Test
    void rejectsRadioWithoutProjectBeforeSaving() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(false);
        RadioRequest request = new RadioRequest(
                7L, "Radio", null, null, null, 50.6, 17.9, true, 26);

        mockMvc.perform(post("/api/map/radios")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verify(radioRepository, never()).save(any(Radio.class));
    }

    @Test
    void listsRadiosForProject() throws Exception {
        Radio radio = new Radio();
        radio.setName("Radio");
        when(radioRepository.findByProjectId(7L)).thenReturn(List.of(radio));

        mockMvc.perform(get("/api/map/radios").param("projectId", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Radio"));
    }

    @Test
    void updatesRadio() throws Exception {
        Radio radio = new Radio();
        radio.setId(11L);
        radio.setProjectId(7L);
        radio.setName("Stare radio");
        radio.setLat(50.6);
        radio.setLng(17.9);
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(radioRepository.findById(11L)).thenReturn(Optional.of(radio));
        when(radioRepository.save(any(Radio.class))).thenAnswer(invocation -> invocation.getArgument(0));
        RadioRequest request = new RadioRequest(
                7L, "Nowe radio", null, null, null, 50.7, 18.0, true, 26);

        mockMvc.perform(put("/api/map/radios/11")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Nowe radio"))
                .andExpect(jsonPath("$.lat").value(50.7));

        verify(radioRepository).save(any(Radio.class));
    }

    @Test
    void replacesCameraPhotoCollectionWhenUpdating() throws Exception {
        Camera camera = new Camera();
        camera.setId(11L);
        camera.setProjectId(7L);
        camera.setName("Kamera");
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(cameraRepository.findById(11L)).thenReturn(Optional.of(camera));
        when(cameraRepository.save(any(Camera.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(put("/api/map/cameras/11")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"projectId":7,"name":"Kamera","lat":50.6,"lng":17.9,
                                 "photos":["data:image/png;base64,QQ==","data:image/webp;base64,Qg=="]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(2))
                .andExpect(jsonPath("$.photos[1]").value("data:image/webp;base64,Qg=="));

        verify(cameraRepository).save(any(Camera.class));
    }

    @Test
    void updatesCameraPositionWithoutChangingOtherDeviceFields() throws Exception {
        Camera camera = new Camera();
        camera.setId(11L);
        camera.setName("Kamera");
        camera.setLat(50.6);
        camera.setLng(17.9);
        when(cameraRepository.findById(11L)).thenReturn(Optional.of(camera));
        when(cameraRepository.save(any(Camera.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(patch("/api/map/cameras/11/position")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lat\":50.8,\"lng\":18.1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lat").value(50.8))
                .andExpect(jsonPath("$.lng").value(18.1))
                .andExpect(jsonPath("$.name").value("Kamera"));

        verify(cameraRepository).save(any(Camera.class));
    }

    @Test
    void updatesRadioPosition() throws Exception {
        Radio radio = new Radio();
        radio.setId(12L);
        radio.setLat(50.6);
        radio.setLng(17.9);
        when(radioRepository.findById(12L)).thenReturn(Optional.of(radio));
        when(radioRepository.save(any(Radio.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(patch("/api/map/radios/12/position")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lat\":50.8,\"lng\":18.1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lat").value(50.8))
                .andExpect(jsonPath("$.lng").value(18.1));

        verify(radioRepository).save(any(Radio.class));
    }

    @Test
    void updatesCameraIconSize() throws Exception {
        Camera camera = new Camera();
        camera.setId(11L);
        when(cameraRepository.findById(11L)).thenReturn(Optional.of(camera));
        when(cameraRepository.save(any(Camera.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(patch("/api/map/cameras/11/icon-size")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"iconSize\":42}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.iconSize").value(42));

        verify(cameraRepository).save(any(Camera.class));
    }

    @Test
    void rejectsOutOfRangeRadioIconSize() throws Exception {
        mockMvc.perform(patch("/api/map/radios/11/icon-size")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"iconSize\":65}"))
                .andExpect(status().isBadRequest());

        verify(radioRepository, never()).save(any(Radio.class));
    }

    @Test
    void updatesRadioIconSize() throws Exception {
        Radio radio = new Radio();
        radio.setId(11L);
        when(radioRepository.findById(11L)).thenReturn(Optional.of(radio));
        when(radioRepository.save(any(Radio.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(patch("/api/map/radios/11/icon-size")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"iconSize\":18}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.iconSize").value(18));

        verify(radioRepository).save(any(Radio.class));
    }

    @Test
    void deletesRadio() throws Exception {
        when(radioRepository.existsById(11L)).thenReturn(true);

        mockMvc.perform(delete("/api/map/radios/11"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(radioRepository).deleteById(11L);
    }

    @Test
    void rejectsFiberWithEmptyOrInvalidCoordinatePath() throws Exception {
        String body = """
                {"projectId":7,"name":"Trasa","pathJson":"[]","color":"#0000FF","thickness":3}
                """;

        when(projectRepository.existsById(7L)).thenReturn(true);
        mockMvc.perform(post("/api/map/fibers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verify(fiberRepository, never()).save(any(Fiber.class));
    }

    @Test
    void rejectsFiberPathWithOutOfRangeCoordinates() throws Exception {
        String body = """
                {"projectId":7,"name":"Trasa","pathJson":"[[91,17.9],[50.7,18.0]]","color":"#0000FF","thickness":3}
                """;

        when(projectRepository.existsById(7L)).thenReturn(true);
        mockMvc.perform(post("/api/map/fibers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verify(fiberRepository, never()).save(any(Fiber.class));
    }

    @Test
    void savesFiberOnlyWhenItHasTwoValidPoints() throws Exception {
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(fiberRepository.save(any(Fiber.class))).thenAnswer(invocation -> invocation.getArgument(0));
        FiberRequest request = new FiberRequest(
                7L, "Trasa", "[[50.6,17.9],[50.7,18.0]]", "#0000FF", 3, true);

        mockMvc.perform(post("/api/map/fibers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Trasa"));

        verify(fiberRepository).save(any(Fiber.class));
    }

    @Test
    void updatesAllFiberParameters() throws Exception {
        Fiber fiber = new Fiber();
        fiber.setId(11L);
        fiber.setProjectId(7L);
        when(projectRepository.existsById(7L)).thenReturn(true);
        when(fiberRepository.findById(11L)).thenReturn(Optional.of(fiber));
        when(fiberRepository.save(any(Fiber.class))).thenAnswer(invocation -> invocation.getArgument(0));
        FiberRequest request = new FiberRequest(
                7L, "Zmieniona trasa", "[[50.6,17.9],[50.8,18.1]]", "#12AB34", 8, true);

        mockMvc.perform(put("/api/map/fibers/11")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Zmieniona trasa"))
                .andExpect(jsonPath("$.color").value("#12AB34"))
                .andExpect(jsonPath("$.thickness").value(8))
                .andExpect(jsonPath("$.pathJson").value("[[50.6,17.9],[50.8,18.1]]"));

        verify(fiberRepository).save(any(Fiber.class));
    }

    @Test
    void updatesFiberThickness() throws Exception {
        Fiber fiber = new Fiber();
        fiber.setId(11L);
        fiber.setThickness(3);
        when(fiberRepository.findById(11L)).thenReturn(Optional.of(fiber));
        when(fiberRepository.save(any(Fiber.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(patch("/api/map/fibers/11/thickness")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"thickness\":8}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.thickness").value(8));

        verify(fiberRepository).save(any(Fiber.class));
    }

    @Test
    void rejectsOutOfRangeFiberThickness() throws Exception {
        mockMvc.perform(patch("/api/map/fibers/11/thickness")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"thickness\":13}"))
                .andExpect(status().isBadRequest());

        verify(fiberRepository, never()).save(any(Fiber.class));
    }
}
