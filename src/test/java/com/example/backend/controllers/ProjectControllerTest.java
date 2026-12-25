package com.example.backend.controllers;

import com.example.backend.ProjectService;
import com.example.model.Project;
import jakarta.servlet.http.HttpSession;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProjectControllerTest {

    private final ProjectService projectService = mock(ProjectService.class);
    private final ProjectController controller = new ProjectController(projectService);

    @Test
    void createsProjectWhenSessionUserIdIsLong() {
        HttpSession session = mock(HttpSession.class);
        when(session.getAttribute("userId")).thenReturn(7L);
        Project created = new Project(12L, "Nowy", 7);
        when(projectService.createProject("Nowy", 7)).thenReturn(created);

        var response = controller.createProject(new ProjectRequest("  Nowy  "), session);

        assertEquals(200, response.getStatusCode().value());
        assertEquals(created, response.getBody());
        verify(projectService).createProject("Nowy", 7);
    }

    @Test
    void initializesDefaultProjectWhenSessionUserIdIsLong() {
        HttpSession session = mock(HttpSession.class);
        when(session.getAttribute("userId")).thenReturn(7L);
        Project project = new Project(1L, "Opole", 7);
        when(projectService.getOrCreateDefaultProject(7)).thenReturn(project);

        var response = controller.initializeDefaultProject(session);

        assertEquals(200, response.getStatusCode().value());
        assertEquals(project, response.getBody());
        verify(projectService).getOrCreateDefaultProject(7);
    }
}
