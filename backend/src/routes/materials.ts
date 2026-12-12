
import { Router } from 'express';
import path from 'node:path';
import { realpath, stat } from 'node:fs/promises';

import { pool } from '../db/pool.ts';
import { isValidId } from '../utils/validation.ts';

import {
  getMaterialFile
} from '../repositories/materials.repository.ts';

export const materials = Router();

materials.get<{ id: string }>(
  '/materials/:id/file',
  async (req, res, next) => {

    // Validate material ID
    if (!isValidId(req.params.id)) {
      res.status(400).json({
        error: {
          code: 'INVALID_ID',
          message: 'Invalid material ID'
        }
      });
      return;
    }

    if (!pool) {
      res.status(503).json({
        error: {
          code: 'DB_UNAVAILABLE',
          message: 'Database unavailable'
        }
      });
      return;
    }

    try {

      const material = await getMaterialFile(
        pool,
        Number(req.params.id)
      );

      // Check existence and sharing approval
      if (!material) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'Material not found'
          }
        });
        return;
      }

      // External Hugging Face material
      if (material.sourceType === 'huggingface') {

        
        let url: URL;

        try {
        url = new URL(material.sourceUrl ?? '');
        } catch {
        res.status(404).json({
            error: {
            code: 'NOT_FOUND',
            message: 'Material unavailable'
            }
        });
        return;
        }


        if (
          url.protocol !== 'https:' ||
          url.hostname !== 'huggingface.co' ||
          url.username ||
          url.password ||
          url.port
        ) {
          res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: 'Material unavailable'
            }
          });
          return;
        }

        res.redirect(302, url.href);
        return;
      }

      // Validate local PDF filename
      const filename = material.storagePath ?? '';

      if (!/^[a-zA-Z0-9_-]+\.pdf$/i.test(filename)) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'File not found'
          }
        });
        return;
      }

      // Resolve upload directory and file
      const uploadDir = await realpath(
        path.resolve(
          process.env.UPLOAD_DIR ?? './uploads'
        )
      );

      const filePath = await realpath(
        path.join(uploadDir, filename)
      );

      // Prevent access outside upload directory
      if (
        path.relative(
          uploadDir,
          path.dirname(filePath)
        ) !== ''
      ) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'File not found'
          }
        });
        return;
      }

      const fileInfo = await stat(filePath);

      if (!fileInfo.isFile()) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'File not found'
          }
        });
        return;
      }

      // Display PDF in browser
      res.type('application/pdf');

      res.setHeader(
        'Content-Disposition',
        'inline'
      );

      res.setHeader(
        'X-Content-Type-Options',
        'nosniff'
      );

      res.sendFile(filePath, error => {
        if (error) next(error);
      });

    } catch (error) {

      const code = (error as NodeJS.ErrnoException).code;

      if (code === 'ENOENT' || code === 'ENOTDIR') {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'File not found'
          }
        });
        return;
      }

      next(error);
    }
  }
);
