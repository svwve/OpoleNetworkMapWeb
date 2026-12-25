package com.example.backend;

import com.example.model.Camera;
import com.example.model.Fiber;
import com.example.model.Project;
import com.example.model.Radio;
import com.example.repository.CameraRepository;
import com.example.repository.FiberRepository;
import com.example.repository.ProjectRepository;
import com.example.repository.RadioRepository;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProjectServiceTest {

    private final ProjectRepository projectRepository = mock(ProjectRepository.class);
    private final CameraRepository cameraRepository = mock(CameraRepository.class);
    private final RadioRepository radioRepository = mock(RadioRepository.class);
    private final FiberRepository fiberRepository = mock(FiberRepository.class);
    private final ProjectService projectService = new ProjectService(
            projectRepository, cameraRepository, radioRepository, fiberRepository);

    @Test
    void createsOpoleProjectWhenNoProjectsExist() {
        when(projectRepository.findAll()).thenReturn(List.of());
        when(projectRepository.save(any(Project.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Project project = projectService.getOrCreateDefaultProject(23);

        assertEquals("Opole", project.getName());
        assertEquals(23, project.getUserId());
        verify(projectRepository).save(any(Project.class));
    }

    @Test
    void returnsFirstExistingProjectInsteadOfCreatingAnother() {
        Project existingProject = new Project(10L, "Existing", 23);
        when(projectRepository.findAll()).thenReturn(List.of(existingProject));

        Project project = projectService.getOrCreateDefaultProject(23);

        assertEquals(existingProject, project);
        verify(projectRepository, never()).save(any(Project.class));
    }

    @Test
    void deletesAssociatedDevicesAndFibersWhenDeletingProject() {
        Camera camera = new Camera();
        Radio radio = new Radio();
        Fiber fiber = new Fiber();
        when(projectRepository.existsById(5L)).thenReturn(true);
        when(cameraRepository.findByProjectId(5L)).thenReturn(List.of(camera));
        when(radioRepository.findByProjectId(5L)).thenReturn(List.of(radio));
        when(fiberRepository.findByProjectId(5L)).thenReturn(List.of(fiber));

        assertTrue(projectService.deleteProject(5L));

        verify(cameraRepository).deleteAll(List.of(camera));
        verify(radioRepository).deleteAll(List.of(radio));
        verify(fiberRepository).deleteAll(List.of(fiber));
        verify(projectRepository).deleteById(5L);
    }
}
