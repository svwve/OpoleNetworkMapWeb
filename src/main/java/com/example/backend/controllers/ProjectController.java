package com.example.backend.controllers;

import com.example.backend.ProjectService;
import com.example.model.Project;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpSession;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/projects")
@Validated
public class ProjectController {

    private final ProjectService projectService;

    @Autowired
    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @GetMapping
    public ResponseEntity<List<Project>> getAllProjects() {
        return ResponseEntity.ok(projectService.getProjects());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Project> getProjectById(@PathVariable @Positive Long id) {
        return projectService.getProjectById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/initialize")
    public ResponseEntity<?> initializeDefaultProject(HttpSession session) {
        Object sessionUserId = session.getAttribute("userId");
        if (!(sessionUserId instanceof Number userId)) {
            return ResponseEntity.status(401).body(Map.of("error", "Zaloguj się ponownie."));
        }
        return ResponseEntity.ok(projectService.getOrCreateDefaultProject(userId.intValue()));
    }

    @PostMapping
    public ResponseEntity<?> createProject(@Valid @RequestBody ProjectRequest request, HttpSession session) {
        Object sessionUserId = session.getAttribute("userId");
        if (!(sessionUserId instanceof Number userId)) {
            return ResponseEntity.status(401).body(Map.of("error", "Zaloguj się ponownie."));
        }

        Project newProject = projectService.createProject(request.name().trim(), userId.intValue());
        if (newProject != null) {
            return ResponseEntity.ok(newProject);
        } else {
            return ResponseEntity.internalServerError().body(Map.of("error", "Błąd podczas tworzenia projektu."));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateProject(@PathVariable @Positive Long id, @Valid @RequestBody ProjectRequest request) {
        Project updatedProject = projectService.updateProject(id, request.name().trim(), null);
        if (updatedProject != null) {
            return ResponseEntity.ok(updatedProject);
        } else {
            return ResponseEntity.notFound().build();
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteProject(@PathVariable @Positive Long id) {
        if (projectService.deleteProject(id)) {
            return ResponseEntity.ok(Map.of("success", true));
        } else {
            return ResponseEntity.notFound().build();
        }
    }
}
