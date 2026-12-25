package com.example.backend;

import com.example.model.Project;
import com.example.repository.CameraRepository;
import com.example.repository.FiberRepository;
import com.example.repository.ProjectRepository;
import com.example.repository.RadioRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final CameraRepository cameraRepository;
    private final RadioRepository radioRepository;
    private final FiberRepository fiberRepository;

    public ProjectService(ProjectRepository projectRepository) {
        this(projectRepository, null, null, null);
    }

    @Autowired
    public ProjectService(ProjectRepository projectRepository,
                          CameraRepository cameraRepository,
                          RadioRepository radioRepository,
                          FiberRepository fiberRepository) {
        this.projectRepository = projectRepository;
        this.cameraRepository = cameraRepository;
        this.radioRepository = radioRepository;
        this.fiberRepository = fiberRepository;
    }

    public List<Project> getProjects() {
        return projectRepository.findAll(Sort.by(Sort.Direction.ASC, "id"));
    }

    public Optional<Project> getProjectById(Long id) {
        return projectRepository.findById(id);
    }

    public Project createProject(String name, Integer userId) {
        if (name == null || name.trim().isEmpty()) {
            return null;
        }

        Project project = new Project(null, name.trim(), userId);
        return projectRepository.save(project);
    }

    public synchronized Project getOrCreateDefaultProject(Integer userId) {
        List<Project> projects = projectRepository.findAll();
        if (!projects.isEmpty()) {
            return projects.get(0);
        }
        return projectRepository.save(new Project(null, "Opole", userId));
    }

    public Project updateProject(Long id, String name, Integer userId) {
        return projectRepository.findById(id).map(project -> {
            if (name != null && !name.trim().isEmpty()) {
                project.setName(name.trim());
            }
            if (userId != null) {
                project.setUserId(userId);
            }
            return projectRepository.save(project);
        }).orElse(null);
    }

    @Transactional
    public boolean deleteProject(Long id) {
        if (projectRepository.existsById(id)) {
            if (cameraRepository != null) {
                cameraRepository.deleteAll(cameraRepository.findByProjectId(id));
            }
            if (radioRepository != null) {
                radioRepository.deleteAll(radioRepository.findByProjectId(id));
            }
            if (fiberRepository != null) {
                fiberRepository.deleteAll(fiberRepository.findByProjectId(id));
            }
            projectRepository.deleteById(id);
            return true;
        }
        return false;
    }
}
