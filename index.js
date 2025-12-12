require('dotenv').config();
const express = require('express');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

// ==========================
// Middleware
// ==========================
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ==========================
// MongoDB connection
// ==========================
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.2o3am.mongodb.net/?appName=Cluster0`;
const client = new MongoClient(uri, {
  serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
});

async function run() {
  try {
    const db = client.db('bloodDb');
    const userCollection = db.collection('users');
    const donationRequestCollection = db.collection('donationRequests');
    const blogCollection = db.collection('blog');
    const donationCollection = db.collection("requests");
    const DonationRequest = db.collection("donation");

    console.log('Connected to MongoDB successfully!');

    // ==========================
    // Get user by query - profile
    // ==========================
    app.get("/user-profile", async (req, res) => {
      const { email } = req.query;

      try {
        const user = await userCollection.findOne({ email });

        if (!user) {
          return res.status(404).json({
            success: false,
            message: "User not found",
          });
        }

        res.json(user);
      } catch (error) {
        res.status(500).json({
          success: false,
          message: "Failed to fetch user profile",
        });
      }
    });

    // ============================================
    // 1️⃣ GET ALL Pending Donation Requests
    // ============================================
    app.get('/requests', async (req, res) => {
      try {
        const requests = await donationRequestCollection
          .find({ donationStatus: "pending" })
          .toArray();

        res.send(requests);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to load donation requests" });
      }
    });


    // ============================================
    // 2️⃣ GET SINGLE Donation Request Details
    // ============================================
    app.get('/requests/:id', async (req, res) => {
      try {
        const id = req.params.id;

        const request = await donationRequestCollection.findOne({
          _id: new ObjectId(id)
        });

        if (!request) {
          return res.status(404).send({ message: "Donation request not found" });
        }

        res.send(request);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to load request details" });
      }
    });

    // ==========================
    // Register user
    // ==========================
    app.post("/register", async (req, res) => {
      try {
        const {
          email,
          name,
          avatar,
          bloodGroup,
          district,
          photoURL,
          upazila,
          password,
        } = req.body;

        const existingUser = await userCollection.findOne({ email });
        if (existingUser) {
          return res.status(400).send({ message: "User already exists!" });
        }

        const newUser = {
          email,
          name,
          avatar,
          bloodGroup,
          district,
          upazila,
          photoURL,
          role: "donor",
          status: "active",
          createdAt: new Date(),
        };

        const result = await userCollection.insertOne(newUser);

        res.status(201).send({
          message: "User registered successfully!",
          userId: result.insertedId,
        });
      } catch (error) {
        res.status(500).send({
          message: "An error occurred while registering the user.",
        });
      }
    });

    // ==========================
    // Get user by email param
    // ==========================
    app.get("/user/:email", async (req, res) => {
      try {
        const { email } = req.params;
        const user = await userCollection.findOne({ email });

        if (!user) {
          return res.status(404).send({ message: "User not found" });
        }

        res.send({
          success: true,
          data: user,
        });
      } catch (error) {
        res.status(500).send({
          message: "Failed to get user",
        });
      }
    });


    // ==========================
    // Get All Users with Pagination and Filtering
    // ==========================
    app.get('/users', async (req, res) => {
      try {
        const { status, page = 1, limit = 10 } = req.query;
        const query = status ? { status } : {};
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const totalUsers = await userCollection.countDocuments(query);
        const users = await userCollection.find(query).skip(skip).limit(parseInt(limit)).toArray();

        res.send({
          totalUsers,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(totalUsers / limit),
          users,
        });
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch users", error });
      }
    });

    // ==========================
    // Update User Status
    // ==========================
    app.patch('/users/:id/status', async (req, res) => {
      try {
        const { id } = req.params;
        const { status } = req.body;
        const result = await userCollection.updateOne({ _id: new ObjectId(id) }, { $set: { status } });

        if (result.modifiedCount === 0) return res.status(404).json({ message: 'User not found' });
        res.json({ message: 'Status updated successfully' });
      } catch (error) {
        res.status(500).json({ message: 'Error updating status' });
      }
    });

    // ==========================
    // Update User Role
    // ==========================
    app.patch('/users/:id/role', async (req, res) => {
      try {
        const { id } = req.params;
        const { role } = req.body;
        const result = await userCollection.updateOne({ _id: new ObjectId(id) }, { $set: { role } });

        if (result.modifiedCount === 0) return res.status(404).json({ message: 'User not found' });
        res.json({ message: 'Role updated successfully' });
      } catch (error) {
        res.status(500).json({ message: 'Error updating role' });
      }
    });

    // ==========================
    // Create Donation Request
    // ==========================
    app.post('/donation-requests', async (req, res) => {
      try {
        const {
          requesterName, requesterEmail, recipientName, recipientDistrict, recipientUpazila,
          hospitalName, fullAddress, bloodGroup, donationDate, donationTime, requestMessage
        } = req.body;

        const requestingUser = await userCollection.findOne({ email: requesterEmail });
        if (!requestingUser || requestingUser.status === 'blocked') {
          return res.status(403).send({ message: 'Blocked users cannot create donation requests.' });
        }

        const newRequest = {
          requesterName, requesterEmail, recipientName, recipientDistrict, recipientUpazila,
          hospitalName, fullAddress, bloodGroup, donationDate, donationTime, requestMessage,
          donationStatus: 'pending', createdAt: new Date()
        };

        const result = await donationRequestCollection.insertOne(newRequest);
        res.status(201).send({ message: 'Donation request created successfully!', requestId: result.insertedId });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: 'Failed to create donation request', error: error.message });
      }
    });

    // Get 3 Recent Donation Requests for a Donor
    app.get('/recent-donation-requests', async (req, res) => {
      const { email } = req.query;

      if (!email) {
        return res.status(400).send({ message: 'User email is required' });
      }

      const user = await userCollection.findOne({ email });
      if (!user || user.role !== 'donor') {
        return res.status(403).send({ message: 'Unauthorized access' });
      }

      const recentRequests = await donationRequestCollection
        .find({ requesterEmail: email, })
        .sort({ createdAt: -1 })
        .limit(3)
        .toArray();

      res.send(recentRequests);
    });

    // donation-requests api
    app.get('/donation-requests/:id', async (req, res) => {
      const { id } = req.params;

      try {
        const request = await donationRequestCollection.findOne({ _id: new ObjectId(id) });
        if (!request) return res.status(404).json({ message: 'Donation request not found' });
        res.status(200).json(request);
      } catch (error) {
        res.status(500).json({ message: 'Error fetching donation request', error });
      }
    });



    // Update Donation Request Status
    app.patch('/donation-requests/:id/status', async (req, res) => {
      const { id } = req.params;
      const { status } = req.body;

      if (!['done', 'canceled', 'pending', 'inprogress'].includes(status)) {
        return res.status(400).json({ message: 'Invalid status' });
      }

      try {
        const result = await donationRequestCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { donationStatus: status } }
        );

        if (result.matchedCount === 0) return res.status(404).json({ message: 'Donation request not found' });

        res.json({ message: 'Donation status updated successfully' });
      } catch (error) {
        res.status(500).json({ message: 'Error updating donation status', error });
      }
    });
    // donation - requests /: id
    app.patch('/donation-requests/:id', async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid ID format' });
      }

      const { recipientName, recipientDistrict, recipientUpazila, donationDate, donationTime, bloodGroup } = req.body;
      const updateData = { recipientName, recipientDistrict, recipientUpazila, donationDate, donationTime, bloodGroup };

      try {
        const result = await donationRequestCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updateData }
        );

        if (result.matchedCount === 0) {
          return res.status(404).json({ message: 'Donation request not found' });
        }

        res.json({ message: 'Donation request updated successfully' });
      } catch (error) {
        console.error('Error updating donation request:', error.message);
        res.status(500).json({ message: 'Error updating donation request', error: error.message });
      }
    });



    // Delete Donation Request
    app.delete('/donation-requests/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) }

      const result = await donationRequestCollection.deleteOne(query);

      if (result.deletedCount === 0) {
        return res.status(404).send({ message: 'Donation request not found' });
      }

      res.send({ message: 'Donation request deleted successfully' });
    });


    app.get('/my-donation-requests', async (req, res) => {
      try {
        const { email, status, page = 1, limit = 10 } = req.query;
        const skip = (page - 1) * limit;

        // Build query
        const query = { requesterEmail: email };
        if (status) {
          query.donationStatus = status;
        }

        // Get total count for pagination
        const total = await donationRequestCollection.countDocuments(query);
        const totalPages = Math.ceil(total / limit);

        // Fetch donations with pagination
        const donations = await donationRequestCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit))
          .toArray();

        res.json({
          donations,
          currentPage: parseInt(page),
          totalPages,
          total
        });

      } catch (error) {
        console.error('Error fetching donation requests:', error);
        res.status(500).json({
          message: 'Error fetching donation requests',
          error: error.message
        });
      }
    });




    // Dashboard Statistics Endpoint
    app.get('/dashboard-statistics', async (req, res) => {
      try {
        const totalUsers = await userCollection.countDocuments();
        const totalRequests = await donationRequestCollection.countDocuments();
        const totalFunding = await donationCollection.aggregate([
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ]).toArray();

        res.send({
          totalUsers,
          totalRequests,
          totalFunding: totalFunding[0]?.total || 0,
        });
      } catch (error) {
        console.error('Failed to fetch statistics:', error);
        res.status(500).send({ message: 'Failed to fetch statistics', error });
      }
    });
    // Get All Users with Pagination and Filtering
    app.get("/users", async (req, res) => {
      try {
        const { status, page = 1, limit = 10 } = req.query;

        const query = status ? { status } : {};
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const totalUsers = await userCollection.countDocuments(query);
        const users = await userCollection
          .find(query)
          .skip(skip)
          .limit(parseInt(limit))
          .toArray();

        res.send({
          totalUsers,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(totalUsers / limit),
          users,
        });
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch users", error });
      }
    });

    // Update user status
    app.patch('/users/:id/status', async (req, res) => {
      try {
        const { id } = req.params;
        const { status } = req.body;

        const result = await userCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status } }
        );

        if (result.modifiedCount === 0) {
          return res.status(404).json({ message: 'User not found' });
        }

        res.json({ message: 'Status updated successfully' });
      } catch (error) {
        res.status(500).json({ message: 'Error updating status' });
      }
    });

    // Update user role
    app.patch('/users/:id/role', async (req, res) => {
      try {
        const { id } = req.params;
        const { role } = req.body;

        const result = await userCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { role } }
        );

        if (result.modifiedCount === 0) {
          return res.status(404).json({ message: 'User not found' });
        }

        res.json({ message: 'Role updated successfully' });
      } catch (error) {
        res.status(500).json({ message: 'Error updating role' });
      }
    });

    // ==========================
    // Get All Donation Requests with Pagination
    // ==========================
    app.get('/all-donation-requests', async (req, res) => {
      const { page = 1, limit = 10, status } = req.query;
      try {
        const query = status ? { donationStatus: status } : {};
        const skip = (parseInt(page) - 1) * parseInt(limit);
        const totalRequests = await donationRequestCollection.countDocuments(query);
        const requests = await donationRequestCollection.find(query).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)).toArray();

        res.send({
          totalRequests,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(totalRequests / limit),
          requests,
        });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: 'Failed to fetch donation requests' });
      }
    });

    // ==========================
    // Update Donation Request Status
    // ==========================
    app.patch('/donation-requests/:id/status', async (req, res) => {
      try {
        const { id } = req.params;
        const { status } = req.body;

        if (!['done', 'canceled', 'pending', 'inprogress'].includes(status)) {
          return res.status(400).send({ message: 'Invalid status update' });
        }

        const result = await donationRequestCollection.updateOne({ _id: new ObjectId(id) }, { $set: { donationStatus: status } });
        if (result.matchedCount === 0) return res.status(404).send({ message: 'Donation request not found' });

        res.send({ message: 'Donation request status updated successfully' });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: 'Failed to update donation request status' });
      }
    });
    // Update entire Donation Request
    app.patch('/donation-requests/:id', async (req, res) => {
      const { id } = req.params;
      const updateData = req.body;

      try {
        const result = await donationRequestCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updateData }
        );

        if (result.matchedCount === 0) {
          return res.status(404).json({ message: 'Donation request not found' });
        }

        res.json({ message: 'Donation request updated successfully' });
      } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error updating donation request', error });
      }
    });


    // ==========================
    // Delete Donation Request
    // ==========================
    app.delete('/donation-requests/:id', async (req, res) => {
      try {
        const { id } = req.params;
        const result = await donationRequestCollection.deleteOne({ _id: new ObjectId(id) });
        if (result.deletedCount === 0) return res.status(404).send({ message: 'Donation request not found' });

        res.send({ message: 'Donation request deleted successfully' });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: 'Failed to delete donation request' });
      }
    });

    // ==========================
    // Blog Management
    // ==========================
    app.post('/content-management/blog', async (req, res) => {
      const { title, thumbnail, content, createdBy } = req.body;
      try {
        const newBlog = { title, thumbnail, content, createdBy, status: 'draft', createdAt: new Date() };
        const result = await blogCollection.insertOne(newBlog);
        res.status(201).send({ message: 'Blog created successfully', blogId: result.insertedId });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: 'Failed to create blog' });
      }
    });

    app.get('/content-management/blogs', async (req, res) => {
      const { status } = req.query;
      try {
        const query = status ? { status } : {};
        const blogs = await blogCollection.find(query).toArray();
        res.send(blogs);
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: 'Failed to fetch blogs' });
      }
    });

    app.patch('/content-management/blogs/:id/publish', async (req, res) => {
      const { id } = req.params;
      try {
        const result = await blogCollection.updateOne({ _id: new ObjectId(id), status: 'draft' }, { $set: { status: 'published' } });
        if (result.matchedCount === 0) return res.status(404).send({ message: 'Blog not found or already published' });
        res.send({ message: 'Blog published successfully' });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: 'Failed to publish blog' });
      }
    });

    app.patch('/content-management/blogs/:id/unpublish', async (req, res) => {
      const { id } = req.params;
      try {
        const result = await blogCollection.updateOne({ _id: new ObjectId(id), status: 'published' }, { $set: { status: 'draft' } });
        if (result.matchedCount === 0) return res.status(404).send({ message: 'Blog not found or already unpublished' });
        res.send({ message: 'Blog unpublished successfully' });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: 'Failed to unpublish blog' });
      }
    });

    app.get('/content-management/blogs/:id', async (req, res) => {
      const { id } = req.params;
      try {
        const blog = await blogCollection.findOne({ _id: new ObjectId(id) });
        if (!blog) return res.status(404).send({ message: 'Blog not found' });
        res.status(200).json(blog);
      } catch (error) {
        res.status(500).json({ message: 'Error fetching blog details', error });
      }
    });

    app.put('/content-management/blogs/:id', async (req, res) => {
      const { id } = req.params;
      const { title, thumbnail, content, createdBy } = req.body;
      try {
        const result = await blogCollection.updateOne({ _id: new ObjectId(id) }, { $set: { title, thumbnail, content, createdBy, updatedAt: new Date() } });
        if (result.modifiedCount > 0) res.status(200).send({ message: 'Blog updated successfully' });
        else res.status(404).send({ message: 'Blog not found' });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: 'Failed to update blog' });
      }
    });

    app.delete('/content-management/blogs/:id', async (req, res) => {
      const { id } = req.params;
      try {
        const result = await blogCollection.deleteOne({ _id: new ObjectId(id) });
        if (result.deletedCount === 0) return res.status(404).send({ message: 'Blog not found' });
        res.send({ message: 'Blog deleted successfully' });
      } catch (err) {
        console.error(err);
        res.status(500).send({ message: 'Failed to delete blog' });
      }
    });

    // Middleware to check if the user is a volunteer
    const isVolunteer = (req, res, next) => {
      if (req.user.role !== "volunteer") {
        return res.status(403).json({ message: "Access denied" });
      }
      next();
    };

  } catch (err) {
    console.error(err);
  }
}

run().catch(console.dir);

// Root endpoint
app.get('/', (req, res) => res.send('Server is running'));

// Start server
app.listen(port, () => console.log(`Server is running on port ${port}`));
