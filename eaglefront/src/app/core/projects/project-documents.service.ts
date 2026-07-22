import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectDocumentCreatePayload,
  ProjectDocumentFolderCreatePayload,
  ProjectDocumentFolderTreeNodeDto,
  ProjectDocumentFolderUpdatePayload,
  ProjectDocumentListItemDto,
  ProjectDocumentUpdatePayload,
  ProjectDocumentVersionDto,
  ProjectDocumentsListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectDocumentFolderTreeList,
  normalizeProjectDocumentList,
  normalizeProjectDocumentListItem,
  normalizeProjectDocumentVersion,
  normalizeProjectDocumentVersionList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

@Injectable({ providedIn: 'root' })
export class ProjectDocumentsService {
  private readonly http = inject(HttpClient);

  listFolders(projectPublicId: string): Observable<ProjectDocumentFolderTreeNodeDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/document-folders`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDocumentFolderTreeList(raw)));
  }

  createFolder(projectPublicId: string, body: ProjectDocumentFolderCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/document-folders`, {
        ParentFolderPublicId: body.parentFolderPublicId?.trim() || null,
        NameAr: body.nameAr,
        NameEn: body.nameEn,
        SortOrder: body.sortOrder,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing folder id in response', null, null);
          }
          return id;
        }),
      );
  }

  updateFolder(
    projectPublicId: string,
    folderPublicId: string,
    body: ProjectDocumentFolderUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/document-folders/${encodeURIComponent(folderPublicId)}`,
        {
          NameAr: body.nameAr,
          NameEn: body.nameEn,
          SortOrder: body.sortOrder,
        },
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  deleteFolder(projectPublicId: string, folderPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/document-folders/${encodeURIComponent(folderPublicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  listDocuments(
    projectPublicId: string,
    query: ProjectDocumentsListQuery = {},
  ): Observable<ProjectDocumentListItemDto[]> {
    let params = new HttpParams();
    const folderId = query.folderPublicId?.trim();
    if (folderId) {
      params = params.set('FolderPublicId', folderId);
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/documents`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDocumentList(raw)));
  }

  createDocument(projectPublicId: string, body: ProjectDocumentCreatePayload): Observable<ProjectDocumentListItemDto> {
    const form = new FormData();
    form.append('File', body.file);
    form.append('Name', body.name);
    form.append('Status', String(body.status));
    if (body.folderPublicId?.trim()) {
      form.append('FolderPublicId', body.folderPublicId.trim());
    }
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/documents`, form)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDocumentListItem(raw)));
  }

  updateDocument(
    projectPublicId: string,
    documentPublicId: string,
    body: ProjectDocumentUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/documents/${encodeURIComponent(documentPublicId)}`,
        {
          Name: body.name,
          Status: body.status,
          FolderPublicId: body.folderPublicId?.trim() || null,
        },
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  deleteDocument(projectPublicId: string, documentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/documents/${encodeURIComponent(documentPublicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  listVersions(projectPublicId: string, documentPublicId: string): Observable<ProjectDocumentVersionDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/documents/${encodeURIComponent(documentPublicId)}/versions`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDocumentVersionList(raw)));
  }

  uploadVersion(projectPublicId: string, documentPublicId: string, file: File): Observable<ProjectDocumentVersionDto> {
    const form = new FormData();
    form.append('File', file);
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/documents/${encodeURIComponent(documentPublicId)}/versions`,
        form,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDocumentVersion(raw)));
  }

  restoreVersion(projectPublicId: string, documentPublicId: string, versionPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/documents/${encodeURIComponent(documentPublicId)}/versions/${encodeURIComponent(versionPublicId)}/restore`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  versionDownloadUrl(projectPublicId: string, documentPublicId: string, versionPublicId: string): string {
    return `api/${projectBase(projectPublicId)}/documents/${encodeURIComponent(documentPublicId)}/versions/${encodeURIComponent(versionPublicId)}/download`;
  }
}
