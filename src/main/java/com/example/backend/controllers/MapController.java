package com.example.backend.controllers;

import com.example.model.Camera;
import com.example.model.Fiber;
import com.example.model.Radio;
import com.example.repository.CameraRepository;
import com.example.repository.FiberRepository;
import com.example.repository.ProjectRepository;
import com.example.repository.RadioRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/map")
@Validated
public class MapController {

    private final CameraRepository cameraRepository;
    private final RadioRepository radioRepository;
    private final FiberRepository fiberRepository;
    private final ProjectRepository projectRepository;
    private final ObjectMapper objectMapper;

    @Autowired
    public MapController(CameraRepository cameraRepository, RadioRepository radioRepository,
                         FiberRepository fiberRepository,
                         ProjectRepository projectRepository, ObjectMapper objectMapper) {
        this.cameraRepository = cameraRepository;
        this.radioRepository = radioRepository;
        this.fiberRepository = fiberRepository;
        this.projectRepository = projectRepository;
        this.objectMapper = objectMapper;
    }



    @GetMapping("/cameras")
    public ResponseEntity<List<Camera>> getCameras(
            @RequestParam(required = false) @Positive Long projectId) {
        if (projectId != null) {
            return ResponseEntity.ok(cameraRepository.findByProjectId(projectId));
        }
        return ResponseEntity.ok(cameraRepository.findAll());
    }

    @GetMapping("/cameras/{id}")
    public ResponseEntity<Camera> getCamera(@PathVariable @Positive Long id) {
        return cameraRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/cameras")
    public ResponseEntity<?> addCamera(@Valid @RequestBody CameraRequest request) {
        if (!projectRepository.existsById(request.projectId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Wybrany projekt nie istnieje."));
        }
        Camera camera = new Camera();
        camera.setProjectId(request.projectId());
        camera.setName(request.name().trim());
        camera.setLat(request.lat());
        camera.setLng(request.lng());
        camera.setDescription(request.description());
        camera.setPhotos(resolvePhotos(request.photos(), request.photoBase64()));
        camera.setIsVisible(request.isVisible() == null || request.isVisible());
        if (request.iconSize() != null) camera.setIconSize(request.iconSize());
        return ResponseEntity.ok(cameraRepository.save(camera));
    }

    @PutMapping("/cameras/{id}")
    public ResponseEntity<?> updateCamera(@PathVariable @Positive Long id,
                                          @Valid @RequestBody CameraRequest request) {
        if (!projectRepository.existsById(request.projectId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Wybrany projekt nie istnieje."));
        }
        return cameraRepository.findById(id).map(camera -> {
            camera.setLat(request.lat());
            camera.setLng(request.lng());
            camera.setName(request.name().trim());
            camera.setDescription(request.description());
            camera.setPhotos(resolvePhotos(request.photos(), request.photoBase64()));
            camera.setProjectId(request.projectId());
            camera.setIsVisible(request.isVisible() == null || request.isVisible());
            if (request.iconSize() != null) camera.setIconSize(request.iconSize());
            return ResponseEntity.ok(cameraRepository.save(camera));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PatchMapping("/cameras/{id}/position")
    public ResponseEntity<?> updateCameraPosition(@PathVariable @Positive Long id,
                                                   @Valid @RequestBody DevicePositionRequest request) {
        return cameraRepository.findById(id).map(camera -> {
            camera.setLat(request.lat());
            camera.setLng(request.lng());
            return ResponseEntity.ok(cameraRepository.save(camera));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PatchMapping("/cameras/{id}/icon-size")
    public ResponseEntity<?> updateCameraIconSize(@PathVariable @Positive Long id,
                                                   @Valid @RequestBody DeviceIconSizeRequest request) {
        return cameraRepository.findById(id).map(camera -> {
            camera.setIconSize(request.iconSize());
            return ResponseEntity.ok(cameraRepository.save(camera));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/cameras/{id}")
    public ResponseEntity<?> deleteCamera(@PathVariable @Positive Long id) {
        if (cameraRepository.existsById(id)) {
            cameraRepository.deleteById(id);
            return ResponseEntity.ok(Map.of("success", true));
        }
        return ResponseEntity.notFound().build();
    }



    @GetMapping("/radios")
    public ResponseEntity<List<Radio>> getRadios(
            @RequestParam(required = false) @Positive Long projectId) {
        if (projectId != null) {
            return ResponseEntity.ok(radioRepository.findByProjectId(projectId));
        }
        return ResponseEntity.ok(radioRepository.findAll());
    }

    @GetMapping("/radios/{id}")
    public ResponseEntity<Radio> getRadio(@PathVariable @Positive Long id) {
        return radioRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/radios")
    public ResponseEntity<?> addRadio(@Valid @RequestBody RadioRequest request) {
        if (!projectRepository.existsById(request.projectId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Wybrany projekt nie istnieje."));
        }
        Radio radio = new Radio();
        radio.setProjectId(request.projectId());
        radio.setName(request.name().trim());
        radio.setLat(request.lat());
        radio.setLng(request.lng());
        radio.setDescription(request.description());
        radio.setPhotos(resolvePhotos(request.photos(), request.photoBase64()));
        radio.setIsVisible(request.isVisible() == null || request.isVisible());
        if (request.iconSize() != null) radio.setIconSize(request.iconSize());
        return ResponseEntity.ok(radioRepository.save(radio));
    }

    @PutMapping("/radios/{id}")
    public ResponseEntity<?> updateRadio(@PathVariable @Positive Long id,
                                         @Valid @RequestBody RadioRequest request) {
        if (!projectRepository.existsById(request.projectId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Wybrany projekt nie istnieje."));
        }
        return radioRepository.findById(id).map(radio -> {
            radio.setLat(request.lat());
            radio.setLng(request.lng());
            radio.setName(request.name().trim());
            radio.setDescription(request.description());
            radio.setPhotos(resolvePhotos(request.photos(), request.photoBase64()));
            radio.setProjectId(request.projectId());
            radio.setIsVisible(request.isVisible() == null || request.isVisible());
            if (request.iconSize() != null) radio.setIconSize(request.iconSize());
            return ResponseEntity.ok(radioRepository.save(radio));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PatchMapping("/radios/{id}/position")
    public ResponseEntity<?> updateRadioPosition(@PathVariable @Positive Long id,
                                                  @Valid @RequestBody DevicePositionRequest request) {
        return radioRepository.findById(id).map(radio -> {
            radio.setLat(request.lat());
            radio.setLng(request.lng());
            return ResponseEntity.ok(radioRepository.save(radio));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PatchMapping("/radios/{id}/icon-size")
    public ResponseEntity<?> updateRadioIconSize(@PathVariable @Positive Long id,
                                                  @Valid @RequestBody DeviceIconSizeRequest request) {
        return radioRepository.findById(id).map(radio -> {
            radio.setIconSize(request.iconSize());
            return ResponseEntity.ok(radioRepository.save(radio));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/radios/{id}")
    public ResponseEntity<?> deleteRadio(@PathVariable @Positive Long id) {
        if (radioRepository.existsById(id)) {
            radioRepository.deleteById(id);
            return ResponseEntity.ok(Map.of("success", true));
        }
        return ResponseEntity.notFound().build();
    }



    @GetMapping("/fibers")
    public ResponseEntity<List<Fiber>> getFibers(
            @RequestParam(required = false) @Positive Long projectId) {
        if (projectId != null) {
            return ResponseEntity.ok(fiberRepository.findByProjectId(projectId));
        }
        return ResponseEntity.ok(fiberRepository.findAll());
    }

    @GetMapping("/fibers/{id}")
    public ResponseEntity<Fiber> getFiber(@PathVariable @Positive Long id) {
        return fiberRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/fibers")
    public ResponseEntity<?> addFiber(@Valid @RequestBody FiberRequest request) {
        if (!projectRepository.existsById(request.projectId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Wybrany projekt nie istnieje."));
        }
        if (!hasValidFiberPath(request.pathJson())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Trasa światłowodu musi zawierać co najmniej dwa prawidłowe punkty."
            ));
        }
        Fiber fiber = new Fiber();
        fiber.setProjectId(request.projectId());
        fiber.setName(request.name().trim());
        fiber.setPathJson(request.pathJson());
        fiber.setColor(request.color());
        fiber.setThickness(request.thickness());
        fiber.setIsVisible(request.isVisible() == null || request.isVisible());
        return ResponseEntity.ok(fiberRepository.save(fiber));
    }

    @PutMapping("/fibers/{id}")
    public ResponseEntity<?> updateFiber(@PathVariable @Positive Long id,
                                         @Valid @RequestBody FiberRequest request) {
        if (!projectRepository.existsById(request.projectId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Wybrany projekt nie istnieje."));
        }
        if (!hasValidFiberPath(request.pathJson())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Trasa światłowodu musi zawierać co najmniej dwa prawidłowe punkty."
            ));
        }
        return fiberRepository.findById(id).map(fiber -> {
            fiber.setName(request.name().trim());
            fiber.setPathJson(request.pathJson());
            fiber.setColor(request.color());
            fiber.setThickness(request.thickness());
            fiber.setProjectId(request.projectId());
            fiber.setIsVisible(request.isVisible() == null || request.isVisible());
            return ResponseEntity.ok(fiberRepository.save(fiber));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PatchMapping("/fibers/{id}/thickness")
    public ResponseEntity<?> updateFiberThickness(@PathVariable @Positive Long id,
                                                   @Valid @RequestBody FiberThicknessRequest request) {
        return fiberRepository.findById(id).map(fiber -> {
            fiber.setThickness(request.thickness());
            return ResponseEntity.ok(fiberRepository.save(fiber));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    private boolean hasValidFiberPath(String pathJson) {
        try {
            JsonNode points = objectMapper.readTree(pathJson);
            if (points == null || !points.isArray() || points.size() < 2) {
                return false;
            }
            for (JsonNode point : points) {
                if (!point.isArray() || point.size() != 2
                        || !point.get(0).isNumber() || !point.get(1).isNumber()) {
                    return false;
                }
                double lat = point.get(0).asDouble();
                double lng = point.get(1).asDouble();
                if (!Double.isFinite(lat) || !Double.isFinite(lng)
                        || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                    return false;
                }
            }
            return true;
        } catch (IOException exception) {
            return false;
        }
    }

    private List<String> resolvePhotos(List<String> photos, String legacyPhoto) {
        if (photos != null) {
            return photos;
        }
        return legacyPhoto == null ? List.of() : List.of(legacyPhoto);
    }

    @DeleteMapping("/fibers/{id}")
    public ResponseEntity<?> deleteFiber(@PathVariable @Positive Long id) {
        if (fiberRepository.existsById(id)) {
            fiberRepository.deleteById(id);
            return ResponseEntity.ok(Map.of("success", true));
        }
        return ResponseEntity.notFound().build();
    }
}
